import type { Muscle } from "./models";

// Grupos mais finos do mapa do corpo (trapézio, lombar, oblíquos, antebraços, abdutores, adutores, cardio).
// A biblioteca licenciada só traz 10 grupos; estes são deduzidos do nome do exercício.
const has = (list: Muscle[], ...add: Muscle[]) => [...new Set([...list, ...add])];
const without = (list: Muscle[], ...rm: Muscle[]) => list.filter((m) => !rm.includes(m));

export function refineMuscles(name: string, muscles: Muscle[]): Muscle[] {
  const n = name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  let m = [...muscles];
  // cardio
  if (/^(esteira|bicicleta ergometrica|burpee|corrida|pular corda|polichinelo|caminhada(?! do fazendeiro)|simulador de caminhada|salto lateral)/.test(n)) return ["cardio"];
  // antebraços (punho), sem confundir com "crucifixo com rotação de punho"
  if (/^(rosca de punho|flexao de punho|rotacao de punho|rotacao de pulso)/.test(n)) return ["antebracos"];
  if (/fazendeiro/.test(n)) m = has(m, "antebracos", "trapezio");
  // trapézio
  if (/^encolhimento/.test(n)) return ["trapezio"];
  if (/^remada alta/.test(n)) m = has(m, "trapezio");
  // lombar
  if (/lombar|^hiperextens|superman/.test(n)) m = ["lombar", ...without(m, "abdomen", "costas", "lombar")];
  if (/bom dia/.test(n)) m = ["lombar", "posteriores"];
  // oblíquos
  if (/obliquo|prancha lateral|abdominal lateral|abdominal com pernas na lateral|^flexao lateral|gir[oa] russo|prancha com flexao de pernas lateral/.test(n)) m = has(m, "obliquos", "abdomen");
  // adutores / abdutores (quadril)
  if (/adutora|aducao/.test(n)) m = ["adutores", ...without(m, "gluteos", "adutores")];
  if (/abdutora|abducao/.test(n)) m = has(m, "abdutores");
  return m;
}
