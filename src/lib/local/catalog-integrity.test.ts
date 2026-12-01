import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCatalog, buildLibrary } from "./catalog";
import { resolveVisual, REVIEW_LOG } from "./exercise-media";
import { LIBRARY_MEDIA } from "./library-media";

const MISSING_BEFORE = ["ex-face-pull", "ex-rosca-elastico", "ex-agachamento-goblet", "ex-ponte-gluteo", "ex-kettlebell-swing", "ex-abducao-elastico", "ex-abdominal-polia", "ex-dead-bug"];

describe("integridade do catálogo de imagens", () => {
  const seeds = buildCatalog();
  const lib = buildLibrary();
  const all = [...seeds, ...lib];

  it("tem 1.145 registros com IDs únicos e preservados", () => {
    expect(seeds).toHaveLength(34);
    expect(lib).toHaveLength(1111);
    expect(new Set(all.map((e) => e.id)).size).toBe(1145);
    expect(lib[0]?.id).toBe("lib-0000");
    expect(lib[1110]?.id).toBe("lib-1110");
    expect(seeds.every((e) => e.id.startsWith("ex-"))).toBe(true);
  });

  it("todos os 1.111 lib-* resolvem para o GIF local do mesmo índice", () => {
    for (const e of lib) {
      const v = resolveVisual(e.id, e.name);
      expect(v?.src).toBe(LIBRARY_MEDIA[Number(e.id.slice(4))]);
      expect(v?.src).toMatch(/^\/media\/library\/im_ex\d+\.gif$/);
      expect(existsSync(`public${v?.src}`), v?.src).toBe(true);
    }
  });

  it("todos os 34 seeds têm imagem, inclusive os 8 que estavam sem", () => {
    for (const e of seeds) {
      const src = resolveVisual(e.id, e.name)?.src;
      expect(src, e.id).toBeTruthy();
      if (src?.startsWith("/media/")) expect(existsSync(`public${src}`), src).toBe(true);
    }
    for (const id of MISSING_BEFORE) expect(resolveVisual(id)?.source).toBe("original");
  });

  it("não inventa aprovação: sem registro persistido, fica pendente", () => {
    for (const e of all) if (!REVIEW_LOG[e.id]) expect(resolveVisual(e.id)?.reviewStatus).toBe("pending");
  });
});

describe("grupos musculares da biblioteca", () => {
  const lib = buildLibrary();
  it("flexora e crucifixo inverso não aparecem como peito (palavra 'flexão' enganava a classificação)", () => {
    const wrong = lib.filter((e) => /flexão de (pernas|dedos|punho|quadril)|flexão lateral|crucifixo inverso|joelho no peito|elevação lateral com braços flexionados/i.test(e.name) && e.muscleGroups.includes("peito"));
    expect(wrong.map((e) => e.name)).toEqual([]);
  });
  it("mesa/cadeira flexora fica em posteriores", () => {
    const curls = lib.filter((e) => /^flexão de pernas/i.test(e.name));
    expect(curls.length).toBeGreaterThan(5);
    for (const e of curls) expect(e.muscleGroups).toContain("posteriores");
  });
});
