// End-to-end student flow: create routine -> activate -> start from Hoje -> log sets -> finish.
import { chromium } from "playwright-core";
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "pt-BR" });
await ctx.addInitScript(() => localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify({ goal: "ganhar", challenge: "x", focus: "x", experience: "x", gym: "x", cardio: true, days: [0, 2, 4], time: "19:00", sex: "m", birth: "1990-01-01", heightCm: 175, weightKg: 80, targetKg: 76, completedAt: "2026-11-30T00:00:00Z" })));
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const step = async (name, fn) => {
  try { await fn(); console.log("ok   " + name); }
  catch (e) { console.log("FAIL " + name + ": " + e.message.split("\n")[0]); await p.screenshot({ path: `${out}/fail.png` }); await b.close(); process.exit(1); }
};
await step("abrir Rotinas", async () => { await p.goto(base + "/rotinas", { waitUntil: "networkidle" }); await p.getByRole("button", { name: "Nova rotina" }).click(); });
await step("nomear rotina", async () => { await p.getByPlaceholder("Ex.: Superior / Inferior").fill("Treino A"); });
await step("adicionar 2 exercícios", async () => {
  for (const q of ["Supino reto", "Rosca direta"]) {
    await p.getByRole("button", { name: "Adicionar exercício do catálogo" }).click();
    await p.getByPlaceholder("Buscar exercício…").fill(q);
    await p.getByRole("dialog").locator("li button").first().click();
    const back = p.getByRole("button", { name: "Voltar ao editor" });
    if (await back.isVisible().catch(() => false)) await back.click();
  }
});
await p.screenshot({ path: `${out}/flow-editor.png`, fullPage: true });
await step("salvar rotina", async () => { await p.getByRole("button", { name: "Salvar no dispositivo" }).click(); await p.getByText("Treino A").first().waitFor(); });
await p.screenshot({ path: `${out}/flow-rotinas.png`, fullPage: true });
await step("ativar rotina (se preciso)", async () => { const a = p.getByRole("button", { name: "Ativar" }); if (await a.count()) await a.first().click(); });
await step("Meu plano mostra o treino, abre a prévia e inicia", async () => {
  await p.goto(base + "/hoje", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${out}/flow-hoje.png`, fullPage: true });
  await p.getByRole("button", { name: "Ver treino" }).click();
  await p.getByRole("dialog").getByText("Supino Reto (barra)").waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/flow-previa.png` });
  await p.getByRole("button", { name: "Iniciar A" }).click();
  await p.waitForURL(/\/treino/);
});
await step("registrar série 1 com carga (bolinha de estado)", async () => {
  await p.getByLabel(/Carga série 1/).first().fill("40");
  await p.getByLabel("Concluir série 1").first().click();
  await p.getByRole("timer").waitFor({ timeout: 5000 });
});
await p.screenshot({ path: `${out}/flow-descanso.png` });
await step("pular descanso", async () => { await p.getByRole("button", { name: "Pular descanso" }).click(); await p.getByRole("timer").waitFor({ state: "detached" }); });
await step("finalizar série 2 pelo botão", async () => { await p.getByRole("button", { name: "Finalizar série 2" }).click(); await p.getByRole("button", { name: "Pular descanso" }).click(); });
await step("finalizar todas as séries -> próximo exercício abre", async () => {
  await p.getByRole("button", { name: "Finalizar todas as séries" }).click();
  await p.getByRole("button", { name: "Finalizar série 1" }).waitFor();
  await p.getByLabel(/concluído$/).first().waitFor();
});
await p.screenshot({ path: `${out}/flow-treino.png`, fullPage: true });
await step("voltar ao exercício concluído", async () => {
  await p.getByRole("button", { name: /^Abrir Supino.*concluído$/ }).click();
  await p.getByRole("region", { name: /Supino/ }).getByRole("button", { name: "Reiniciar exercício" }).waitFor();
  await p.screenshot({ path: `${out}/flow-revisar.png`, fullPage: true });
});
await step("reiniciar exercício mantém a carga", async () => {
  await p.getByRole("button", { name: "Reiniciar exercício" }).click();
  await p.getByRole("button", { name: "Reiniciar", exact: true }).click();
  await p.getByRole("region", { name: /Supino/ }).getByRole("button", { name: "Finalizar série 1" }).waitFor();
  const v = await p.getByLabel(/Carga série 1/).first().inputValue();
  if (v !== "40") throw new Error("carga esperada 40, veio " + v);
});
await step("refazer e voltar ao próximo exercício", async () => {
  await p.getByRole("button", { name: "Finalizar todas as séries" }).click();
  await p.getByRole("region", { name: /Rosca/ }).waitFor();
});
await step("concluir treino", async () => {
  await p.getByRole("button", { name: "Concluir treino" }).click();
  await p.getByRole("button", { name: "Concluir", exact: true }).click();
  await p.waitForURL(/\/hoje/);
});
await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/flow-fim.png`, fullPage: true });
await step("Atividades mostra o treino concluído com as séries", async () => {
  await p.goto(base + "/atividades", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: /Treino A · Sessão A/ }).first().click();
  const d = p.getByRole("dialog");
  await d.getByText("Supino Reto (barra)").waitFor();
  await d.getByText(/40 kg/).first().waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/flow-atividade-detalhe.png` });
  await p.keyboard.press("Escape");
  const treinos = await p.getByRole("region", { name: "Resumo do período" }).textContent();
  if (!/Treinoss*1/.test(treinos)) throw new Error("resumo: " + treinos);
  await p.screenshot({ path: `${out}/flow-atividades.png`, fullPage: true });
});
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await b.close();
