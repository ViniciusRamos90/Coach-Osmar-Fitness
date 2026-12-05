// Cenários avançados (cada um numa instalação limpa). Uso: node scripts/e2e/cenarios.mjs <base> <out> [filtro]
// Motor/aparelho por variável: ENGINE=chrome|webkit|firefox, DEVICE="iPhone SE"|"Pixel 7"|...
import { readFileSync } from "node:fs";
import { launch, mobileContext, ENGINE } from "./_browser.mjs";

const [base, out = "e2e-out", only = ""] = process.argv.slice(2);
const ANAMNESE = { goal: "ganhar", challenge: "rotina", focus: "Pernas", experience: "intermediario", gym: "equipada", cardio: true, days: [0, 2, 4], time: "19:00", sex: "Masculino", birth: "1990-01-01", heightCm: 175, weightKg: 80, targetKg: 76, completedAt: "2026-11-30T00:00:00Z" };
const b = await launch();
const results = [];

/** Grava direto no banco do app (depois que o app já abriu e criou as tabelas). */
const putRows = (page, store, rows) => page.evaluate(([store, rows]) => new Promise((res, rej) => {
  const r = indexedDB.open("treino-local");
  r.onsuccess = () => { const db = r.result; const tx = db.transaction(store, "readwrite"); for (const row of rows) tx.objectStore(store).put(row); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); };
  r.onerror = () => rej(r.error);
}), [store, rows]);
const countRows = (page, store, pred) => page.evaluate(([store, pred]) => new Promise((res) => {
  const r = indexedDB.open("treino-local");
  r.onsuccess = () => { const db = r.result; const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => { db.close(); res(q.result.filter(new Function("x", "return " + pred)).length); }; };
}), [store, pred]);

const now = () => new Date().toISOString();
const plan = (weekdays = []) => ({
  id: "plano-teste", name: "Plano Teste", status: "active", order: 0, createdAt: now(), updatedAt: now(), studentId: "local",
  sessions: [{ id: "sA", name: "Treino A", weekdays, exercises: [
    { id: "e1", exerciseId: "ex-supino-reto-barra", order: 0, targetSets: 3, repMin: 8, repMax: 12, restSeconds: 60 },
    { id: "e2", exerciseId: "ex-agachamento-livre", order: 1, targetSets: 2, repMin: 10, repMax: 10, restSeconds: 30 },
  ] }],
});

async function scenario(name, fn, { anamnese = true, offlineOk = false } = {}) {
  if (only && !name.includes(only)) return;
  const ctx = await mobileContext(b);
  if (anamnese) await ctx.addInitScript((a) => { if (!localStorage.getItem("coach-osmar:anamnese:local")) localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify(a)); }, ANAMNESE);
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e).split("\n")[0]));
  // sem internet, o service worker responde 504 para imagem que nunca foi vista (sem ele, o navegador também não teria)
  p.on("response", (r) => { if (r.status() >= 400 && !(offlineOk && r.status() === 504)) errors.push(`HTTP ${r.status()} ${new URL(r.url()).pathname}`); });
  p.on("console", (m) => { if (m.type() === "error" && !(offlineOk && /Failed to (load|fetch)|ERR_INTERNET_DISCONNECTED|NetworkError|net::/i.test(m.text()))) errors.push(m.text().slice(0, 160)); });
  const t0 = Date.now();
  try {
    await fn(p, ctx);
    if (errors.length) throw new Error("erros no console: " + errors.slice(0, 3).join(" | "));
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`ok   ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    results.push({ name, ok: false });
    console.log(`FAIL ${name}: ${e.message.split("\n")[0]}`);
    await p.screenshot({ path: `${out}/cenario-falha-${results.length}.png` }).catch(() => {});
  }
  await ctx.close();
}
const expectTrue = (cond, msg) => { if (!cond) throw new Error(msg); };
const open = async (p, path) => { await p.goto(base + path, { waitUntil: "networkidle" }); };
const withPlan = async (p, weekdays) => { await open(p, "/hoje"); await putRows(p, "routines", [plan(weekdays)]); await p.reload({ waitUntil: "networkidle" }); };

// 1) Recarregar a página no meio do treino não perde nada
await scenario("recarregar no meio do treino mantém séries e cargas", async (p) => {
  await withPlan(p);
  await p.getByRole("button", { name: "Iniciar", exact: true }).click();
  await p.waitForURL(/\/treino/);
  await p.getByLabel(/Carga série 1/).first().fill("52,5");
  await p.getByLabel("Concluir série 1").first().click();
  await p.getByRole("button", { name: "Pular descanso" }).click();
  await p.reload({ waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Finalizar série 2" }).waitFor();
  expectTrue((await p.getByLabel(/Carga série 1/).first().inputValue()) === "52.5", "carga da série 1 perdida");
  await p.getByLabel("Série 1 concluída").first().waitFor();
});

// 2) Sem internet na academia: depois de aberto, o treino funciona offline
await scenario("sem internet: inicia e registra o treino offline", async (p, ctx) => {
  await withPlan(p);
  await p.waitForTimeout(3000); // app aberto em casa por alguns segundos (baixa as telas em segundo plano)
  await ctx.setOffline(true);
  await p.getByRole("button", { name: "Iniciar", exact: true }).click();
  await p.waitForURL(/\/treino/, { timeout: 15000 });
  await p.getByLabel(/Carga série 1/).first().fill("40");
  await p.getByLabel("Concluir série 1").first().click();
  await p.getByRole("timer").waitFor();
  await p.getByRole("button", { name: "Pular descanso" }).click();
  await p.getByRole("button", { name: "Concluir treino" }).click();
  await p.getByRole("button", { name: "Concluir", exact: true }).click();
  await p.waitForURL(/\/hoje/, { timeout: 15000 });
  await ctx.setOffline(false);
  expectTrue((await countRows(p, "sessions", "x.status === 'completed'")) === 1, "treino offline não foi salvo");
}, { offlineOk: true });

// 3) Navegar pelas abas sem internet
await scenario("sem internet: navega por todas as abas", async (p, ctx) => {
  await open(p, "/hoje");
  await p.waitForTimeout(3000);
  await ctx.setOffline(true);
  for (const tab of ["Atividades", "Exercícios", "Corpo", "Meu Treino"]) {
    await p.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: tab }).click();
    await p.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 15000 });
  }
  await ctx.setOffline(false);
}, { offlineOk: true });

// 4) Dados corrompidos no aparelho não podem travar o app
await scenario("dados corrompidos no aparelho não travam o app", async (p) => {
  await p.addInitScript(() => { localStorage.setItem("coach-osmar:appdata:v1", "{isso não é json"); localStorage.setItem("coach-osmar:anamnese:local", "<<<corrompido>>>"); });
  await p.goto(base + "/hoje", { waitUntil: "networkidle" });
  const body = await p.locator("body").innerText();
  expectTrue(/Qual seu objetivo|Meu Treino/.test(body), "tela em branco ou erro: " + body.slice(0, 80));
}, { anamnese: false });

// 5) Entradas inválidas
await scenario("carga aceita vírgula e ignora letras; peso inválido não salva", async (p) => {
  await withPlan(p);
  await p.getByRole("button", { name: "Iniciar", exact: true }).click();
  await p.waitForURL(/\/treino/);
  const carga = p.getByLabel(/Carga série 1/).first();
  await carga.pressSequentially("ab12,5x");
  expectTrue((await carga.inputValue()) === "12,5", "filtro de carga: " + (await carga.inputValue()));
  await p.getByLabel("Concluir série 1").first().click();
  await p.getByRole("button", { name: "Pular descanso" }).click();
  expectTrue((await countRows(p, "sessions", "x.setLogs.some(l => l.load === 12.5)")) === 1, "12,5 não virou 12.5 kg");
  await open(p, "/corpo");
  await p.getByRole("button", { name: "Registrar peso ou medidas" }).click();
  await p.getByLabel("Peso (kg)").fill("abc");
  await p.getByRole("button", { name: "Salvar medidas" }).click();
  await p.waitForTimeout(400);
  const stored = await p.evaluate(() => localStorage.getItem("coach-osmar:appdata:v1") ?? "");
  expectTrue(!/"weightKg":\s*NaN|"weightKg":null/.test(stored) && !/abc/.test(stored), "peso inválido gravado");
});

// 6) Toque duplo não duplica
await scenario("toque duplo em 'Iniciar' cria um único treino", async (p) => {
  await withPlan(p);
  await p.getByRole("button", { name: "Iniciar", exact: true }).dblclick();
  await p.waitForURL(/\/treino/);
  await p.waitForTimeout(600);
  const n = await countRows(p, "sessions", "x.status === 'in_progress'");
  expectTrue(n === 1, `${n} treinos em andamento`);
});

await scenario("toque duplo em 'Novo treino' e 'Montar treino' cria um só", async (p) => {
  await open(p, "/admin/treinos");
  await p.getByRole("button", { name: "Novo treino" }).first().dblclick();
  await p.waitForURL(/\/admin\/treinos\/./);
  await p.waitForTimeout(500);
  expectTrue((await countRows(p, "routines", "true")) === 1, "Novo treino duplicou");
  await open(p, "/admin");
  await p.getByRole("listitem", { name: /deste aparelho/ }).getByRole("button", { name: "Montar treino" }).dblclick();
  await p.waitForURL(/\/admin\/treinos\/./);
  await p.waitForTimeout(500);
  const made = await countRows(p, "routines", "x.studentId === 'local'");
  expectTrue(made === 1, "Montar treino criou " + made);
});

await scenario("nomes e e-mails longos não estouram a tela", async (p) => {
  await open(p, "/admin");
  await putRows(p, "students", [{ id: "longo", name: "Maria Aparecida dos Santos Oliveira Bacchiega", email: "maria.aparecida.dos.santos.oliveira@exemplo-muito-longo.com.br", goal: "Hipertrofia e definição muscular", createdAt: now() }]);
  await putRows(p, "routines", [{ ...plan(), id: "plano-longo", name: "Treino de força e hipertrofia para membros superiores", studentId: "longo" }]);
  for (const path of ["/admin", "/admin/treinos", "/admin/treinos/plano-longo"]) {
    await open(p, path);
    await p.getByRole("heading", { level: 1 }).first().waitFor().catch(() => {});
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expectTrue(over <= 1, `${path}: ${over}px para fora da tela`);
  }
});

// 7) Muito histórico (1 ano de treinos)
await scenario("1 ano de histórico (300 treinos) abre rápido e soma certo", async (p) => {
  await open(p, "/atividades");
  const rows = Array.from({ length: 300 }, (_, i) => {
    const d = new Date(Date.now() - i * 864e5 * 1.2); const s = d.toISOString();
    return { id: "h" + i, name: "Treino " + i, startedAt: s, endedAt: new Date(d.getTime() + 45 * 6e4).toISOString(), status: "completed", plan: [],
      setLogs: [1, 2, 3].map((n) => ({ id: `h${i}-${n}`, exerciseId: "ex-supino-reto-barra", setNumber: n, reps: 10, load: 50, loadUnit: "kg", status: "done", createdAt: s, updatedAt: s })) };
  });
  await putRows(p, "sessions", rows);
  const t0 = Date.now();
  await p.reload({ waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Tudo" }).click();
  const resumo = p.getByRole("region", { name: "Resumo do período" });
  await resumo.getByText("300", { exact: true }).waitFor({ timeout: 10000 });
  const ms = Date.now() - t0;
  expectTrue(ms < 6000, `lento: ${ms} ms`);
  await resumo.getByText("900", { exact: true }).waitFor(); // 300 treinos × 3 séries
});

// 8) Treinos sem dia fixo (decisão 2026-12-05): sugere o próximo e o aluno escolhe qualquer um; descanso termina sozinho
await scenario("sem dia fixo: sugere o próximo, aluno inicia outro treino; descanso fecha sozinho", async (p) => {
  await p.clock.install({ time: new Date("2026-12-06T09:00:00") }); // domingo
  await open(p, "/hoje");
  const two = plan([1]); // dia antigo gravado (terça): deve ser ignorado
  two.sessions.push({ id: "sB", name: "Treino B", exercises: [{ id: "e3", exerciseId: "ex-agachamento-livre", order: 0, targetSets: 2, repMin: 10, repMax: 10, restSeconds: 60 }] });
  await putRows(p, "routines", [two]);
  await p.reload({ waitUntil: "networkidle" });
  const card = p.getByRole("region", { name: "Próximo treino" });
  await card.getByRole("heading", { name: "Treino A" }).waitFor();
  for (const old of ["Treino de hoje", "dia de descanso", "Treinar mesmo assim"]) expectTrue(!(await p.getByText(old).count()), "ainda aparece: " + old);
  await p.getByRole("button", { name: /^B Treino B/ }).click(); // escolhe o B na lista
  await p.getByRole("dialog").getByRole("button", { name: "Iniciar B" }).click();
  await p.waitForURL(/\/treino/);
  await p.getByText("Treino B").first().waitFor();
  await p.getByLabel("Concluir série 1").first().click();
  await p.getByRole("timer").waitFor();
  await p.clock.runFor(61_000);
  await p.getByRole("timer").waitFor({ state: "detached", timeout: 5000 });
});

// 9) Só teclado: concluir uma série sem tocar na tela
await scenario("só teclado: registra uma série com Tab e Enter", async (p) => {
  await withPlan(p);
  await p.getByRole("button", { name: "Iniciar", exact: true }).focus();
  await p.keyboard.press("Enter");
  await p.waitForURL(/\/treino/);
  await p.getByLabel(/Carga série 1/).first().focus();
  await p.keyboard.type("30");
  await p.keyboard.press("Tab");
  await p.keyboard.press("Enter");
  await p.getByRole("timer").waitFor();
});

// 10) Quem já usava o app (versão antiga do banco) mantém os favoritos
await scenario("atualização do app mantém favoritos antigos", async (p) => {
  await p.goto(base + "/favicon.png");
  await p.evaluate(() => new Promise((res) => {
    const r = indexedDB.open("treino-local", 20); // banco da versão anterior (Dexie v2 = 20)
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore("exercises", { keyPath: "id" }).createIndex("name", "name");
      const rt = db.createObjectStore("routines", { keyPath: "id" }); rt.createIndex("status", "status"); rt.createIndex("order", "order");
      const se = db.createObjectStore("sessions", { keyPath: "id" }); se.createIndex("status", "status"); se.createIndex("startedAt", "startedAt");
      db.createObjectStore("prefs", { keyPath: "id" });
      db.createObjectStore("students", { keyPath: "id" }).createIndex("name", "name");
    };
    r.onsuccess = () => { const db = r.result; const tx = db.transaction("exercises", "readwrite");
      tx.objectStore("exercises").put({ id: "lib-0001", name: "x", muscleGroups: ["peito"], equipment: "barra", instructions: [], caution: "", isFavorite: true });
      tx.objectStore("exercises").put({ id: "ex-supino-reto-barra", name: "x", muscleGroups: ["peito"], equipment: "barra", instructions: [], caution: "", isFavorite: true });
      tx.oncomplete = () => { db.close(); res(); }; };
  }));
  await open(p, "/exercicios");
  const treino = plan(); treino.sessions[0].exercises[1].exerciseId = "lib-0001"; // favoritos aparecem quando estão no treino do aluno
  await putRows(p, "routines", [treino]);
  await p.reload({ waitUntil: "networkidle" });
  await p.getByText("2 salvos").waitFor({ timeout: 10000 });
});

// 10b) O aluno só acessa os exercícios que o personal colocou no treino dele
await scenario("aluno só vê os exercícios do treino dele", async (p) => {
  await open(p, "/exercicios");
  await p.getByText("Seu personal ainda não montou seu treino").waitFor(); // sem treino: nada da biblioteca
  expectTrue((await p.getByRole("button", { name: "Ver costas" }).count()) === 0, "mapa apareceu sem treino");
  await withPlan(p);
  await open(p, "/exercicios");
  await p.getByRole("button", { name: /^Todos ?2 exercícios$/ }).waitFor();
  await p.getByRole("button", { name: /^Peito ?1 exercício$/ }).waitFor();
  expectTrue((await p.getByRole("button", { name: /^Bíceps ?[0-9]/ }).count()) === 0, "grupo sem exercício no mapa");
  await p.screenshot({ path: `${out}/ex-so-do-treino.png`, fullPage: true });
  await open(p, "/exercicios?grupo=todos&q=rosca");
  await p.getByText("Nenhum exercício encontrado").waitFor();
  await open(p, "/exercicios?ex=lib-0001"); // endereço direto de exercício fora do treino
  await p.getByText("Exercício não disponível").waitFor();
  expectTrue((await p.getByText("Como fazer").count()) === 0, "detalhe de exercício fora do treino abriu");
  await open(p, "/exercicios?ex=ex-supino-reto-barra");
  await p.getByRole("dialog").getByText("Como fazer").waitFor();
  await open(p, "/hoje"); // busca rápida do topo
  await p.keyboard.press("Control+k");
  await p.getByRole("dialog").getByRole("option", { name: "Supino reto com barra" }).waitFor();
  expectTrue((await p.getByRole("option", { name: /Rosca/ }).count()) === 0, "busca rápida mostra exercício fora do treino");
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: /Treino livre/ }).click(); // adicionar durante o treino
  await p.waitForURL((u) => u.pathname === "/treino");
  await p.getByRole("button", { name: "Opções do treino" }).click();
  await p.getByRole("menuitem", { name: "Adicionar exercício" }).click();
  await p.getByRole("dialog").getByText("2 exercício(s)").waitFor();
  await open(p, "/admin/treinos/plano-teste"); // o personal continua com a biblioteca inteira
  await p.getByRole("button", { name: "Adicionar exercício" }).first().click();
  await p.getByRole("dialog").getByLabel("Buscar exercício na biblioteca").fill("rosca direta");
  await p.getByRole("dialog").getByRole("button", { name: /Rosca Direta/i }).first().waitFor();
});

// 10c) Calendário: tocar no dia mostra o treino feito; setas voltam semanas
await scenario("calendário mostra o que foi treinado em cada dia", async (p) => {
  await withPlan(p);
  const when = (days) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(8, 0, 0, 0); return d; };
  const wd = (new Date().getDay() + 6) % 7;
  const s = when(wd + 7).toISOString(); // segunda da semana passada
  await putRows(p, "sessions", [{ id: "cal", name: "Plano Teste · Treino A", routineId: "plano-teste", routineSessionId: "sA", startedAt: s, endedAt: new Date(Date.parse(s) + 40 * 6e4).toISOString(), status: "completed", plan: [], setLogs: [{ id: "c1", exerciseId: "ex-supino-reto-barra", setNumber: 1, reps: 10, load: 55, loadUnit: "kg", status: "done", createdAt: s, updatedAt: s }] }]);
  await p.reload({ waitUntil: "networkidle" });
  const cal = p.getByRole("region", { name: "Calendário de treinos" });
  expectTrue(await cal.getByRole("button", { name: "Próxima semana" }).isDisabled(), "deixou ir para o futuro");
  await cal.getByRole("button", { name: "Semana anterior" }).click();
  await cal.getByText("Semana passada").waitFor();
  await cal.getByRole("button", { name: /: treinou A$/ }).click();
  const d = p.getByRole("dialog");
  await d.getByText("Você treinou: Treino A.").waitFor();
  await d.getByText("10 reps × 55 kg").waitFor();
  await d.getByText(/40 min/).waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/calendario-dia.png` });
  await p.keyboard.press("Escape");
  await cal.getByRole("button", { name: /: não treinou$/ }).first().click();
  await d.getByText("Você não treinou neste dia.").waitFor();
  await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/calendario.png` });
  expectTrue(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "conteúdo saindo da tela");
});

// 11) Acessibilidade automática (axe) nas telas principais: sem violações graves
await scenario("acessibilidade (axe): sem violações sérias ou críticas", async (p) => {
  const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
  await withPlan(p);
  const found = [];
  for (const path of ["/hoje", "/atividades", "/exercicios", "/exercicios?grupo=peito", "/corpo", "/perfil", "/admin", "/admin/treinos", "/convite?nome=Ana&email=ana%40x.com"]) {
    await open(p, path);
    await p.addScriptTag({ content: axe });
    const v = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations
      .filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} (${x.nodes.length}) ${x.nodes[0]?.target?.join(" ")}`));
    for (const x of v) found.push(`${path}: ${x}`);
  }
  // editor do personal com exercício e com aviso (toast) na tela
  await open(p, "/admin/treinos");
  await p.getByRole("button", { name: /Novo treino/ }).first().click();
  await p.waitForURL(/treinos\/.+/);
  await p.addScriptTag({ content: axe });
  await p.getByRole("button", { name: "Adicionar exercício" }).first().click().catch(() => {});
  await p.getByRole("button", { name: /^Adicionar / }).first().click();
  await p.keyboard.press("Escape");
  await p.locator("[data-sonner-toast]").first().waitFor();
  await p.waitForFunction(() => { const x = document.querySelector("[data-sonner-toast][data-front=true]"); return x && getComputedStyle(x).opacity === "1"; }); // sem medir no meio da animação
  // avisos de trás da pilha ficam cobertos e semitransparentes de propósito (só o da frente é lido)
  const ve = await p.evaluate(async () => (await window.axe.run({ exclude: [['[data-sonner-toast][data-front="false"]']] }, { resultTypes: ["violations"] })).violations
    .filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} (${x.nodes.length}) ${x.nodes[0]?.target?.join(" ")}`));
  for (const x of ve) found.push(`editor com exercício: ${x}`);
  if (found.length) { console.log("     " + found.join("\n     ")); throw new Error(`${found.length} violação(ões) grave(s)`); }
});

await b.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n[${ENGINE}] ${results.length - failed}/${results.length} cenários ok`);
process.exit(failed ? 1 : 0);
