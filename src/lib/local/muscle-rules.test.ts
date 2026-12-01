import { describe, expect, it } from "vitest";
import { refineMuscles } from "./muscle-rules";
import { baseLibrary } from "./db";
import { MUSCLES } from "./models";

describe("grupos do mapa do corpo", () => {
  it("deduz os grupos novos pelo nome", () => {
    expect(refineMuscles("Encolhimento de Ombros (barra)", ["ombros"])).toEqual(["trapezio"]);
    expect(refineMuscles("Remada Alta (barra)", ["costas"])).toEqual(["costas", "trapezio"]);
    expect(refineMuscles("Hiperextensão Lombar (barra)", ["costas"])).toEqual(["lombar"]);
    expect(refineMuscles("Giro Russo (halteres)", ["abdomen"])).toEqual(["abdomen", "obliquos"]);
    expect(refineMuscles("Rosca de Punho (barra)", ["biceps"])).toEqual(["antebracos"]);
    expect(refineMuscles("Cadeira Adutora", ["gluteos"])).toEqual(["adutores"]);
    expect(refineMuscles("Cadeira Abdutora", ["gluteos"])).toEqual(["gluteos", "abdutores"]);
    expect(refineMuscles("Esteira", ["abdomen"])).toEqual(["cardio"]);
  });
  it("não confunde nomes parecidos", () => {
    expect(refineMuscles("Crucifixo com Rotação de Punho (halteres)", ["peito"])).toEqual(["peito"]);
    expect(refineMuscles("Caminhada do Fazendeiro (barra hexagonal)", ["abdomen"])).toEqual(["abdomen", "antebracos", "trapezio"]);
    expect(refineMuscles("Abdominal bicicleta", ["abdomen"])).toEqual(["abdomen"]);
    expect(refineMuscles("Flexão de Braços Lateral", ["peito"])).toEqual(["peito"]);
  });
  it("todo grupo do mapa tem exercícios", () => {
    const lib = baseLibrary();
    for (const m of MUSCLES) expect(lib.filter((e) => e.muscleGroups.includes(m)).length, m).toBeGreaterThan(0);
  });
});
