// Exercícios: mapa do corpo -> grade filtrada -> filtros -> detalhe -> favoritar.
import { chromium } from "playwright-core";
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "pt-BR" });
await ctx.addInitScript(() => localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify({ goal: "ganhar", challenge: "x", focus: "x", experience: "x", gym: "x", cardio: true, days: [0], time: "19:00", sex: "m", birth: "1990-01-01", heightCm: 175, weightKg: 80, targetKg: 76, completedAt: "2026-11-30T00:00:00Z" })));
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const step = async (name, fn) => {
  try { await fn(); console.log("ok   " + name); }
  catch (e) { console.log("FAIL " + name + ": " + e.message.split("\n")[0]); await p.screenshot({ path: `${out}/ex-fail.png` }); await b.close(); process.exit(1); }
};
const count = async () => Number((await p.getByText(/^\d+ exercícios?$/).first().textContent()).split(" ")[0]);
await step("tela inicial com mapa", async () => {
  await p.goto(base + "/exercicios", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: /^Peito: \d+ exercícios$/ }).waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/ex-mapa.png`, fullPage: true });
});
await step("girar para costas", async () => {
  await p.getByRole("button", { name: "Ver costas" }).click();
  await p.getByRole("button", { name: /^Costas: \d+ exercícios$/ }).waitFor();
  await p.screenshot({ path: `${out}/ex-mapa-costas.png`, fullPage: true });
  await p.getByRole("button", { name: "Ver frente" }).click();
});
let peito = 0;
await step("tocar em Peito abre grade filtrada", async () => {
  peito = Number((await p.getByRole("button", { name: /^Peito: / }).getAttribute("aria-label")).match(/(\d+) exerc/)[1]);
  await p.getByRole("button", { name: /^Peito: / }).click();
  await p.getByRole("button", { name: /Peito/ }).first().waitFor();
  if ((await count()) !== peito) throw new Error(`esperava ${peito}, veio ${await count()}`);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}/ex-grade.png` });
});
await step("filtro equipamento reduz a lista", async () => {
  await p.getByRole("button", { name: "Equipamento" }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Halteres" }).click();
  await p.waitForTimeout(300);
  const n = await count();
  if (!(n > 0 && n < peito)) throw new Error("contagem " + n);
});
await step("abrir detalhe e favoritar", async () => {
  await p.locator("ul.grid li button").first().click();
  const d = p.getByRole("dialog");
  await d.getByText("Como fazer").waitFor();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/ex-detalhe.png` });
  await d.getByRole("button", { name: /^Favoritar/ }).click();
  await d.getByRole("button", { name: /^Remover .* dos favoritos/ }).waitFor();
  await p.keyboard.press("Escape");
});
await step("favoritos mostra o salvo", async () => {
  await p.getByRole("button", { name: "Favoritos", exact: true }).click();
  await p.waitForTimeout(300);
  if ((await count()) !== 1) throw new Error("favoritos " + (await count()));
});
await step("lista + busca + voltar ao mapa", async () => {
  await p.getByRole("button", { name: "Favoritos", exact: true }).click();
  await p.getByRole("button", { name: "Mostrar em lista" }).click();
  await p.getByLabel("Buscar exercício por nome").fill("supino");
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/ex-lista.png` });
  await p.getByRole("button", { name: "Voltar ao mapa do corpo" }).click();
  await p.getByRole("button", { name: "Ver costas" }).waitFor();
});
await step("busca na tela inicial vai para resultados", async () => {
  await p.getByLabel("Buscar exercício por nome").fill("r");
  await p.getByRole("button", { name: "Voltar ao mapa do corpo" }).waitFor();
  await p.keyboard.type("osca");
  await p.waitForTimeout(500);
  const v = await p.getByLabel("Buscar exercício por nome").inputValue();
  if (v !== "rosca") throw new Error("busca ficou " + v);
});
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await b.close();
