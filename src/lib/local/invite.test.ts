import { describe, expect, it } from "vitest";
import { inviteLink, inviteMessage, readInvite } from "./invite";
import { isEmail, planNameFor } from "./models";

describe("convite do aluno", () => {
  const s = { name: "Ana Paula Lima", email: "ana@exemplo.com" };
  it("gera link que volta com nome e e-mail", () => {
    const link = inviteLink("https://app.exemplo.com/", s);
    expect(link.startsWith("https://app.exemplo.com/convite?")).toBe(true);
    expect(readInvite(new URL(link).search)).toEqual({ name: "Ana Paula Lima", email: "ana@exemplo.com" });
    expect(readInvite("")).toBeNull();
  });
  it("monta a mensagem com o nome e o link", () => {
    const m = inviteMessage("https://app.exemplo.com", s);
    expect(m.body).toContain("Olá, Ana!");
    expect(m.body).toContain(m.link);
  });
  it("valida e-mail e nomeia o treino pelo primeiro nome", () => {
    expect(isEmail("ana@exemplo.com")).toBe(true);
    expect(isEmail("ana@exemplo")).toBe(false);
    expect(isEmail("ana exemplo.com")).toBe(false);
    expect(planNameFor("  Ana Paula ")).toBe("Treino de Ana");
  });
});
