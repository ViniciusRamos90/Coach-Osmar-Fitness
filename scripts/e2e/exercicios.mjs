// Exercícios: mapa do corpo -> grade filtrada -> filtros -> detalhe -> favoritar.
import { readFileSync } from "node:fs";
import { launch, mobileContext, desktopContext } from "./_browser.mjs";
const [base, out] = process.argv.slice(2);
const b = await launch();
const ctx = await mobileContext(b);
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
// Treino com a biblioteca inteira, para testar mapa, filtros e busca com muitos exercícios (a restrição ao treino está em cenarios.mjs).
const ids = ["ex-supino-reto-barra", ...[...readFileSync("src/lib/local/library-data.ts", "utf8").matchAll(/^  [[]([0-9]+), /gm)].map((m) => `lib-${m[1].padStart(4, "0")}`)];
await step("personal monta um treino com muitos exercícios", async () => {
  if (ids.length < 1000) throw new Error("biblioteca com " + ids.length);
  await p.goto(base + "/exercicios", { waitUntil: "networkidle" });
  await p.getByText("Seu personal ainda não montou seu treino").waitFor();
  await p.evaluate((ids) => new Promise((res, rej) => {
    const r = indexedDB.open("treino-local");
    r.onsuccess = () => { const db = r.result; const tx = db.transaction("routines", "readwrite"); const now = new Date().toISOString();
      tx.objectStore("routines").put({ id: "grande", name: "Plano", status: "active", order: 0, createdAt: now, updatedAt: now, studentId: "local", sessions: [{ id: "a", name: "A", exercises: ids.map((exerciseId, order) => ({ id: "e" + order, exerciseId, order, targetSets: 3, repMin: 8, repMax: 12, restSeconds: 60 })) }] });
      tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); };
  }), ids);
});
await step("tela inicial com mapa", async () => {
  await p.goto(base + "/exercicios", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: /^Peito\s*\d+ exercícios$/ }).waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/ex-mapa.png`, fullPage: true });
});
const imgOk = () => p.evaluate(() => { const i = document.querySelector('img[src^="/body/"]'); return !!i && i.complete && i.naturalWidth > 500; });
await step("mapa anatômico (imagem) com os grupos da frente", async () => {
  await p.waitForFunction(() => { const i = document.querySelector('img[src="/body/frente.webp"]'); return i && i.complete && i.naturalWidth > 500; });
  for (const g of ["Ombros", "Peito", "Bíceps", "Oblíquos", "Abdutores", "Quadríceps", "Cardio", "Abdômen", "Antebraços", "Adutores"]) {
    const n = Number((await p.getByRole("button", { name: new RegExp(`^${g}\\s*\\d+ exercícios$`) }).innerText()).match(/(\d+) exerc/)[1]);
    if (!(n > 0)) throw new Error(`${g} sem exercícios`);
  }
});
await step("girar para costas", async () => {
  await p.getByRole("button", { name: "Ver costas" }).click();
  await p.getByRole("button", { name: /^Costas\s*\d+ exercícios$/ }).waitFor();
  for (const g of ["Trapézio", "Tríceps", "Lombar", "Glúteos", "Posteriores", "Panturrilhas", "Cardio"]) await p.getByRole("button", { name: new RegExp(`^${g}\\s*\\d+ exercícios$`) }).waitFor();
  await p.waitForFunction(() => { const i = document.querySelector('img[src="/body/costas.webp"]'); return i && i.complete && i.naturalWidth > 500; });
  if (!(await imgOk())) throw new Error("imagem das costas não carregou");
  await p.screenshot({ path: `${out}/ex-mapa-costas.png`, fullPage: true });
  await p.getByRole("button", { name: "Ver frente" }).click();
});
let peito = 0;
await step("tocar em Peito abre grade filtrada", async () => {
  peito = Number((await p.getByRole("button", { name: /^Peito\s*\d/ }).innerText()).match(/(\d+) exerc/)[1]);
  await p.getByRole("button", { name: /^Peito\s*\d/ }).click();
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
