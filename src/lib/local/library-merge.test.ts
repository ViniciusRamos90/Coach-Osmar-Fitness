import { describe, expect, it } from "vitest";
import { baseLibrary, mergeOverrides } from "./db";

describe("biblioteca no código + ajustes do usuário no banco", () => {
  it("monta a biblioteca completa, ordenada, com metadados padrão nos lib-*", () => {
    const base = baseLibrary();
    expect(base.length).toBe(1145);
    expect(new Set(base.map((e) => e.id)).size).toBe(base.length);
    for (let i = 1; i < base.length; i++) expect(base[i - 1]!.name <= base[i]!.name).toBe(true);
    expect(base.filter((e) => e.id.startsWith("lib-")).every((e) => e.metadata)).toBe(true);
    expect(base.every((e) => !e.isFavorite)).toBe(true);
  });
  it("aplica favoritos e metadados do usuário sem mexer no resto", () => {
    const base = baseLibrary();
    const [a, b] = [base[0]!, base[1]!];
    const meta = { ...a.metadata!, status: "reviewed" as const };
    const merged = mergeOverrides(base, [{ id: a.id, isFavorite: true }, { id: b.id, metadata: meta }, { id: "nao-existe", isFavorite: true }]);
    expect(merged.length).toBe(base.length);
    expect(merged[0]!.isFavorite).toBe(true);
    expect(merged[1]!.metadata).toEqual(meta);
    expect(merged[1]!.isFavorite).toBe(false);
    expect(base[0]!.isFavorite).toBe(false); // não altera a biblioteca original
  });
});
