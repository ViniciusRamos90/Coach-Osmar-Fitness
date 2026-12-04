import { beforeEach, describe, expect, it, vi } from "vitest";
import { dismiss, dismissedRecently, isIOS } from "./install";

describe("app instalável", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  });

  it("reconhece iPhone, iPad (inclusive o que se apresenta como Mac) e não confunde com Android ou Mac", () => {
    expect(isIOS("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Safari/604.1", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0)).toBe(false);
    expect(isIOS("Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/120 Mobile", 5)).toBe(false);
  });

  it("'Agora não' esconde o cartão por 14 dias e depois ele volta", () => {
    expect(dismissedRecently()).toBe(false);
    dismiss();
    const t = Number(localStorage.getItem("coach-osmar:instalar-depois"));
    expect(dismissedRecently(t + 13 * 864e5)).toBe(true);
    expect(dismissedRecently(t + 15 * 864e5)).toBe(false);
  });
});
