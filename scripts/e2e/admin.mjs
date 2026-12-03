// Painel do personal: monta treino A/B com dias e descanso, atribui ao aluno e confere no app do aluno.
import { launch, mobileContext, desktopContext } from "./_browser.mjs";
const [base, out] = process.argv.slice(2);
const b = await launch();
const ctx = await desktopContext(b);
await ctx.addInitScript(() => {
  Object.defineProperty(navigator, "share", { configurable: true, value: async (d) => { window.__shared = d.text; } });
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied = t; } } });
});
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
await step("novo aluno exige e-mail válido", async () => {
  await p.getByRole("button", { name: "Novo aluno" }).click();
  await p.getByLabel("Nome").fill("Maria Souza");
  await p.getByRole("button", { name: "Salvar" }).click();
  await p.getByText("Informe o e-mail").waitFor();
  await p.getByLabel("E-mail").fill("maria@exemplo");
  await p.getByRole("button", { name: "Salvar" }).click();
  await p.getByText("E-mail inválido").waitFor();
  await p.getByLabel("E-mail").fill("Maria@Exemplo.com");
  await p.getByRole("button", { name: "Salvar" }).click();
});
await step("convite só por link e só marca enviado quando o personal confirma", async () => {
  const d = p.getByRole("dialog");
  await d.getByText("Convidar Maria").waitFor();
  for (const n of [/e-mail/i, /WhatsApp/]) if ((await d.getByRole("link", { name: n }).count()) + (await d.getByRole("button", { name: n }).count())) throw new Error("convite ainda tem " + n);
  if (!(await d.locator("pre").innerText()).includes("/convite?nome=Maria")) throw new Error("mensagem sem o link");
  await d.getByRole("button", { name: "Copiar link" }).waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/admin-convite.png` });
  // fechar sem confirmar NÃO marca como enviado (o e-mail pode não ter saído)
  await d.getByRole("button", { name: "Copiar link" }).click();
  await d.getByText("Você conseguiu enviar o convite?").waitFor();
  await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  if (await p.getByText(/Convite enviado/).count()) throw new Error("marcou como enviado sem confirmação");
  await p.getByRole("listitem", { name: "Maria Souza" }).getByRole("button", { name: "Convidar" }).click();
  if (!(await p.evaluate(() => window.__copied)).includes("/convite?nome=Maria")) throw new Error("link copiado errado");
  await p.getByRole("dialog").getByRole("button", { name: "Compartilhar link" }).click();
  await p.getByText("Você conseguiu enviar o convite?").waitFor();
  if (!(await p.evaluate(() => window.__shared)).includes("/convite?nome=Maria")) throw new Error("link compartilhado errado");
  await p.screenshot({ path: `${out}/admin-convite-confirmar.png` });
  await p.getByRole("button", { name: "Sim, enviei" }).click();
  await p.getByText(/Convite enviado/).waitFor();
  await p.screenshot({ path: `${out}/admin-alunos.png` });
});
await step("montar treino cria um só, já atribuído, e o nome acompanha o aluno", async () => {
  const card = p.getByRole("listitem", { name: "Maria Souza" });
  await card.getByRole("button", { name: "Montar treino" }).click();
  await p.waitForURL(/\/admin\/treinos\//);
  await p.getByText("O aluno já vê este treino no app.").waitFor();
  if ((await p.getByLabel("Nome do treino", { exact: true }).inputValue()) !== "Treino de Maria") throw new Error("nome do treino");
  await p.getByRole("link", { name: "Alunos" }).first().click();
  await p.getByRole("listitem", { name: "Maria Souza" }).getByRole("button", { name: "Editar treino" }).waitFor();
  await p.getByRole("button", { name: "Opções de Maria Souza" }).click();
  await p.getByRole("menuitem", { name: "Editar dados" }).click();
  await p.getByLabel("Nome").fill("Mariana Souza");
  await p.getByRole("button", { name: "Salvar" }).click();
  await p.getByRole("listitem", { name: "Mariana Souza" }).getByRole("link", { name: "Treino de Mariana" }).waitFor();
});
await step("escolher treino mostra de quem é cada treino", async () => {
  await p.getByRole("button", { name: "Opções de João Teste" }).click();
  await p.getByRole("menuitem", { name: "Atribuir treino existente" }).click();
  await p.getByRole("dialog").getByText("Hoje com Mariana Souza (será transferido)").waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/admin-atribuir.png` });
  await p.keyboard.press("Escape");
});
await step("novo treino abre o editor", async () => {
  await p.getByRole("link", { name: "Treinos" }).first().click();
  await p.getByRole("button", { name: "Novo treino" }).first().click();
  await p.getByLabel("Nome do treino", { exact: true }).fill("Plano Teste");
});
await step("treino A: padrão de séries/repetições/descanso aparece antes de ter exercícios", async () => {
  const cfg = p.getByRole("group", { name: "Configuração do treino A" });
  await cfg.getByRole("button", { name: "Diminuir séries padrão do treino A" }).click(); // 3 → 2
  await cfg.getByLabel("Repetições mínimas padrão do treino A", { exact: true }).fill("10");
  await cfg.getByLabel("Repetições máximas padrão do treino A", { exact: true }).fill("15");
  const between = cfg.getByRole("radiogroup", { name: "Descanso entre exercícios do treino A" });
  if ((await between.getByRole("radio", { name: "Nenhum" }).getAttribute("aria-checked")) !== "true") throw new Error("sem escolha deveria ser 'Nenhum'");
  await between.getByRole("radio", { name: "90s" }).click();
  if ((await cfg.getByLabel("Séries padrão do treino A", { exact: true }).inputValue()) !== "2") throw new Error("séries padrão não mudou");
});
await step("treino A: supino herda o padrão, descanso 30s entre séries, dia de hoje", async () => {
  await p.getByLabel("Buscar exercício na biblioteca").fill("supino reto");
  await p.getByRole("button", { name: "Adicionar Supino Reto (barra)" }).click();
  const n = "Supino Reto (barra)";
  if ((await p.getByLabel(`Séries de ${n}`, { exact: true }).inputValue()) !== "2") throw new Error("séries não herdou o padrão");
  if ((await p.getByLabel(`Repetições mínimas de ${n}`, { exact: true }).inputValue()) !== "10" || (await p.getByLabel(`Repetições máximas de ${n}`, { exact: true }).inputValue()) !== "15") throw new Error("repetições não herdaram o padrão");
  const rest = p.getByRole("radiogroup", { name: `Descanso de ${n}` }).getByRole("radio", { name: "30s" });
  await rest.click();
  if ((await rest.getAttribute("aria-checked")) !== "true") throw new Error("30s não marcado");
  await p.getByRole("button", { name: `Aumentar séries de ${n}` }).click();
  await p.getByRole("button", { name: `Diminuir séries de ${n}` }).click();
  if ((await p.getByLabel(`Séries de ${n}`, { exact: true }).inputValue()) !== "2") throw new Error("botões − e + não funcionam");
  await p.getByLabel("Buscar exercício na biblioteca").fill("supino inclinado");
  await p.getByRole("button", { name: "Adicionar Supino Inclinado (barra)" }).click();
  await p.getByRole("group", { name: "Dias do treino A" }).getByRole("button", { name: new RegExp("^" + DAYS[today]) }).click();
});
await step("treino B: rosca, descanso 120s, amanhã", async () => {
  await p.getByRole("button", { name: "Treino B" }).click();
  await p.getByLabel("Buscar exercício na biblioteca").fill("rosca direta");
  await p.locator("aside ul li button").first().click();
  await p.getByRole("radiogroup", { name: /^Descanso de / }).getByRole("radio", { name: "120s" }).click();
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
await step("app do aluno: treino de hoje é o A, 30s entre séries e 90s entre exercícios", async () => {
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
  await p.getByLabel("Concluir série 2").click();
  await p.getByText("Descanso até o próximo exercício").waitFor();
  const t2 = Number(await p.getByRole("timer").textContent());
  if (!(t2 >= 88 && t2 <= 90)) throw new Error("descanso entre exercícios " + t2);
  await p.waitForTimeout(1500);
  if (!(await p.getByRole("dialog", { name: "Descanso" }).isVisible())) throw new Error("descanso entre exercícios fechou sozinho");
  await p.screenshot({ path: `${out}/admin-aluno-descanso-entre.png` });
  await p.getByRole("button", { name: "Pular descanso" }).click();
  await p.locator("header, div").getByRole("button", { name: "Opções do treino" }).click();
  await p.getByRole("menuitem", { name: "Cancelar treino" }).click();
  await p.getByRole("button", { name: "Cancelar treino" }).click();
  await p.waitForURL(/\/hoje/);
});
await step("convite numa instalação nova: cadastro uma vez só", async () => {
  const c2 = await mobileContext(b);
  const q = await c2.newPage();
  q.on("pageerror", (e) => errors.push(String(e)));
  await q.goto(base + "/convite?nome=Ana%20Lima&email=ana%40exemplo.com", { waitUntil: "networkidle" });
  await q.getByText("Olá, Ana!").waitFor();
  await q.getByText("ana@exemplo.com").waitFor();
  await q.getByRole("button", { name: "Fazer meu cadastro" }).waitFor();
  const lw = (await q.getByRole("img", { name: "Coach Osmar Bacchiega" }).boundingBox()).width;
  if (lw < 245) throw new Error("logo do convite pequena: " + lw);
  await q.screenshot({ path: `${out}/convite.png` });
  await q.getByRole("button", { name: "Fazer meu cadastro" }).click();
  await q.getByRole("progressbar", { name: "Progresso do questionário" }).waitFor();
  const ow = (await q.getByRole("img", { name: "Coach Osmar Bacchiega" }).first().boundingBox()).width;
  if (ow < 210) throw new Error("logo do questionário pequena: " + ow);
  await q.screenshot({ path: `${out}/onboarding-logo.png` });
  // até a pergunta de experiência: objetivo → desafio → (texto) → foco → experiência
  await q.getByText("Ganhar músculos").click();
  await q.getByText("Manter a rotina").click();
  await q.getByRole("button", { name: "Continuar" }).click();
  await q.getByRole("radio", { name: "Pernas" }).click();
  await q.getByText("Avançado", { exact: true }).waitFor();
  await q.screenshot({ path: `${out}/onboarding-experiencia.png` });
  // horário e nascimento por lista simples (sem relógio nem calendário do celular)
  await q.getByText("Avançado", { exact: true }).click();
  await q.getByText("Academia equipada").click();
  await q.getByText("Incluir cardio", { exact: true }).click();
  await q.getByRole("button", { name: "Continuar" }).click();
  if (await q.locator('input[type="time"], input[type="date"]').count()) throw new Error("ainda usa o relógio do celular");
  await q.getByLabel("Horário do treino").selectOption("07:30");
  await q.waitForTimeout(400);
  await q.screenshot({ path: `${out}/onboarding-hora.png` });
  await q.getByRole("button", { name: "Continuar" }).click();
  await q.getByRole("button", { name: "Continuar" }).click();
  await q.getByRole("radio", { name: "Feminino" }).click();
  await q.getByLabel("Ano").waitFor();
  await q.getByRole("button", { name: "Continuar" }).click();
  await q.getByRole("alert").filter({ hasText: "Escolha dia, mês e ano" }).waitFor(); // vazio não passa
  await q.getByLabel("Dia").selectOption("31");
  await q.getByLabel("Mês").selectOption("02");
  if ((await q.getByLabel("Dia").inputValue()) !== "") throw new Error("aceitou 31 de fevereiro");
  await q.getByLabel("Dia").selectOption("29");
  await q.getByLabel("Ano").selectOption("1991");
  if ((await q.getByLabel("Dia").inputValue()) !== "") throw new Error("aceitou 29/02 em ano comum");
  await q.getByLabel("Ano").selectOption("1992");
  await q.getByLabel("Dia").selectOption("29");
  await q.waitForTimeout(400);
  await q.screenshot({ path: `${out}/onboarding-nascimento.png` });
  if (await q.getByRole("alert").filter({ hasText: "Escolha dia" }).count()) throw new Error("aviso continua com data certa");
  if (await q.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) throw new Error("data saindo da tela");
  await q.getByRole("button", { name: "Continuar" }).click();
  await q.getByRole("textbox", { name: "cm" }).fill("165");
  await q.getByRole("button", { name: "Continuar" }).click();
  await q.getByRole("textbox", { name: "kg" }).fill("60");
  await q.getByRole("button", { name: "Continuar" }).click();
  await q.getByText("Qual seu peso ideal?").waitFor();
  await q.getByRole("textbox", { name: "kg" }).fill("58");
  await q.getByRole("button", { name: "Continuar" }).click();
  await q.getByRole("button", { name: "Começar meu treino" }).click({ timeout: 15000 });
  await q.getByRole("button", { name: "Sim, eu me comprometo" }).click();
  await q.waitForFunction(() => localStorage.getItem("coach-osmar:anamnese:local"));
  const saved = await q.evaluate(() => JSON.parse(localStorage.getItem("coach-osmar:anamnese:local")));
  if (saved.time !== "07:30" || saved.birth !== "1992-02-29") throw new Error("salvou " + saved.time + " " + saved.birth);
  // simula o fim do questionário e confere que ele não volta
  await q.evaluate(() => localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify({ goal: "ganhar", challenge: "x", focus: "x", experience: "avancado", gym: "equipada", cardio: true, days: [0, 3], time: "19:00", sex: "Feminino", birth: "1990-01-01", heightCm: 165, weightKg: 60, targetKg: 58, completedAt: new Date().toISOString() })));
  await q.goto(base + "/perfil", { waitUntil: "networkidle" });
  await q.getByText("Ana Lima").first().waitFor();
  if (await q.getByRole("button", { name: "Refazer anamnese" }).count()) throw new Error("botão de refazer ainda existe");
  if (await q.getByRole("progressbar", { name: "Progresso do questionário" }).count()) throw new Error("questionário voltou");
  const card = q.getByRole("region", { name: "Minhas respostas do cadastro" });
  await card.getByText("Avançado").waitFor();
  await card.getByText("Seg, Qui").waitFor();
  await q.screenshot({ path: `${out}/perfil-respostas.png`, fullPage: true });
  // o personal vê as mesmas respostas no perfil do aluno
  await q.goto(base + "/admin", { waitUntil: "networkidle" });
  await q.getByRole("button", { name: "Ana Lima", exact: true }).click();
  const prof = q.getByRole("dialog");
  await prof.getByText("ana@exemplo.com").waitFor();
  await prof.getByRole("region", { name: "Respostas do cadastro" }).getByText("Avançado").waitFor();
  await q.waitForTimeout(400);
  await q.screenshot({ path: `${out}/admin-perfil-aluno.png`, fullPage: true });
  await q.keyboard.press("Escape");
  await q.goto(base + "/convite?nome=Ana%20Lima&email=ana%40exemplo.com", { waitUntil: "networkidle" });
  await q.getByText("Você já está cadastrado").waitFor();
  await c2.close();
});
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await b.close();
