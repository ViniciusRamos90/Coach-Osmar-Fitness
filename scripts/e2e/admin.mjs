// Painel do personal: monta treino A/B com dias e descanso, atribui ao aluno e confere no app do aluno.
import { chromium } from "playwright-core";
const [base, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: "pt-BR" });
await ctx.addInitScript(() => localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify({ goal: "ganhar", challenge: "x", focus: "x", experience: "x", gym: "x", cardio: true, days: [0], time: "19:00", sex: "m", birth: "1990-01-01", heightCm: 175, weightKg: 80, targetKg: 76, completedAt: "2026-11-30T00:00:00Z" })));
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const step = async (name, fn) => {
  try { await fn(); console.log("ok   " + name); }
  catch (e) { console.log("FAIL " + name + ": " + e.message.split("\n")[0]); await p.screenshot({ path: `${out}/admin-fail.png` }); await b.close(); process.exit(1); }
};
const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const today = (new Date().getDay() + 6) % 7;
const tomorrow = (today + 1) % 7;

await step("alunos: aluno deste aparelho aparece e é renomeado", async () => {
  await p.goto(base + "/admin", { waitUntil: "networkidle" });
  await p.getByText("Aluno deste aparelho").waitFor();
  await p.getByRole("button", { name: "Opções de Aluno deste aparelho" }).click();
  await p.getByRole("menuitem", { name: "Editar dados" }).click();
  await p.getByLabel("Nome").fill("João Teste");
  await p.getByLabel("Objetivo").fill("Ganhar massa");
  await p.getByRole("button", { name: "Salvar" }).click();
  await p.getByText("João Teste").waitFor();
});
await step("novo aluno", async () => {
  await p.getByRole("button", { name: "Novo aluno" }).click();
  await p.getByLabel("Nome").fill("Maria Souza");
  await p.getByRole("button", { name: "Salvar" }).click();
  await p.getByText("Maria Souza").waitFor();
  await p.screenshot({ path: `${out}/admin-alunos.png` });
});
await step("novo treino abre o editor", async () => {
  await p.getByRole("link", { name: "Treinos" }).first().click();
  await p.getByRole("button", { name: "Novo treino" }).first().click();
  await p.getByLabel("Nome do treino", { exact: true }).fill("Plano Teste");
});
await step("treino A: supino, descanso 30s, dia de hoje", async () => {
  await p.getByLabel("Buscar exercício na biblioteca").fill("supino reto");
  await p.getByRole("button", { name: "Adicionar Supino Reto (barra)" }).click();
  await p.getByRole("radio", { name: "30s" }).click();
  if ((await p.getByRole("radio", { name: "30s" }).getAttribute("aria-checked")) !== "true") throw new Error("30s não marcado");
  await p.getByRole("group", { name: "Dias do treino A" }).getByRole("button", { name: new RegExp("^" + DAYS[today]) }).click();
});
await step("treino B: rosca, descanso 120s, amanhã", async () => {
  await p.getByRole("button", { name: "Treino B" }).click();
  await p.getByLabel("Buscar exercício na biblioteca").fill("rosca direta");
  await p.locator("aside ul li button").first().click();
  await p.getByRole("radio", { name: "120s" }).click();
  await p.getByRole("group", { name: "Dias do treino B" }).getByRole("button", { name: new RegExp("^" + DAYS[tomorrow]) }).click();
});
await step("atribuir ao aluno deste aparelho", async () => {
  await p.getByLabel("Aluno").selectOption("local");
  await p.getByText("O aluno já vê este treino no app.").waitFor();
  await p.getByRole("status").filter({ hasText: "Salvo" }).first().waitFor();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/admin-editor.png`, fullPage: true });
});
await step("lista de treinos mostra dias e aluno", async () => {
  await p.getByRole("link", { name: "Voltar aos treinos" }).click();
  await p.getByText(`A: ${DAYS[today]} · B: ${DAYS[tomorrow]}`).waitFor();
  await p.getByText("Aluno: João Teste").waitFor();
  await p.screenshot({ path: `${out}/admin-treinos.png` });
});
await step("celular: editor usável", async () => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByRole("link", { name: /Plano Teste/ }).click();
  await p.getByRole("button", { name: "Adicionar exercício" }).waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/admin-editor-celular.png`, fullPage: true });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error("conteúdo saindo da tela");
});
await step("app do aluno: treino de hoje é o A, com descanso de 30s", async () => {
  await p.goto(base + "/hoje", { waitUntil: "networkidle" });
  await p.getByText("Treino de hoje").waitFor();
  await p.getByText("Plano Teste · 2 treinos").waitFor();
  await p.screenshot({ path: `${out}/admin-aluno-hoje.png`, fullPage: true });
  await p.getByRole("button", { name: "Iniciar", exact: true }).click();
  await p.waitForURL(/\/treino/);
  await p.getByText("30seg").first().waitFor();
  await p.getByLabel("Concluir série 1").click();
  const t = Number(await p.getByRole("timer").textContent());
  if (!(t >= 28 && t <= 30)) throw new Error("descanso " + t);
  await p.getByRole("button", { name: "Pular descanso" }).click();
  await p.locator("header, div").getByRole("button", { name: "Opções do treino" }).click();
  await p.getByRole("menuitem", { name: "Cancelar treino" }).click();
  await p.getByRole("button", { name: "Cancelar treino" }).click();
  await p.waitForURL(/\/hoje/);
});
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await b.close();
