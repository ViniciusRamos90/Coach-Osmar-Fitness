// App instalável + avisos dos links de convite. Uso: node scripts/e2e/instalar.mjs <base> <out>
// Motor por variável: ENGINE=chrome|webkit|firefox. O service worker só existe na versão publicada (build);
// contra o servidor de desenvolvimento essa parte é pulada e avisada.
import { readFileSync } from "node:fs";
import { launch, ENGINE } from "./_browser.mjs";

const [base, out = "e2e-out"] = process.argv.slice(2);
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const ANAMNESE = { goal: "ganhar", challenge: "rotina", focus: "Pernas", experience: "intermediario", gym: "equipada", cardio: true, days: [0, 2, 4], time: "19:00", sex: "Masculino", birth: "1990-01-01", heightCm: 175, weightKg: 80, targetKg: 76, completedAt: "2026-11-30T00:00:00Z" };
const b = await launch();
const results = [];
const expectTrue = (cond, msg) => { if (!cond) throw new Error(msg); };
const go = async (p, path) => {
  try { await p.goto(base + path, { waitUntil: "networkidle" }); }
  catch (e) { if (!/NS_BINDING_ABORTED|interrupted/.test(e.message)) throw e; await p.waitForTimeout(1500); await p.goto(base + path, { waitUntil: "networkidle" }); }
};
const axe = async (p) => {
  await p.addScriptTag({ content: readFileSync("node_modules/axe-core/axe.min.js", "utf8") });
  const v = await p.evaluate(async (ff) => (await window.axe.run({ exclude: [["[data-sonner-toaster]"]] }, ff ? { rules: { "aria-dialog-name": { enabled: false } } } : {})).violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} ${x.nodes[0]?.target}`), ENGINE === "firefox");
  expectTrue(!v.length, "acessibilidade: " + v.join(", "));
};

async function scenario(name, fn, { ua, init } = {}) {
  const opts = { locale: "pt-BR", viewport: { width: 390, height: 844 } };
  if (ENGINE !== "firefox") Object.assign(opts, { isMobile: true, hasTouch: true });
  if (ua) opts.userAgent = ua; // Firefox não simula "celular", mas aceita se apresentar como iPhone/Android
  const ctx = await b.newContext(opts);
  await ctx.addInitScript((a) => { if (!localStorage.getItem("coach-osmar:anamnese:local")) localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify(a)); }, ANAMNESE);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e).split("\n")[0]));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to (load|fetch)|ERR_INTERNET_DISCONNECTED|NetworkError|net::|access control|FetchEvent|Load failed|Cannot load/i.test(m.text())) {
    // Firefox mostra objetos como "JSHandle@object": lê o conteúdo para o erro ficar legível
    const text = /JSHandle@/.test(m.text()) ? m.args().map((x) => String(x)).join(" ") + " :: " + JSON.stringify(m.location()) : m.text();
    errors.push(text.slice(0, 200));
  } });
  try {
    const note = await fn(p, ctx);
    if (errors.length) throw new Error("erros no console: " + errors.slice(0, 3).join(" | "));
    results.push(true);
    console.log(`ok   ${name}${note ? ` (${note})` : ""}`);
  } catch (e) {
    results.push(false);
    console.log(`FAIL ${name}: ${e.message.split("\n")[0]}`);
    await p.screenshot({ path: `${out}/instalar-falha-${results.length}.png` }).catch(() => {});
  }
  await ctx.close();
}

await scenario("manifesto e ícones do app", async (p) => {
  await go(p, "/hoje");
  const head = await p.evaluate(() => ({ manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href"), apple: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href") }));
  expectTrue(head.manifest === "/manifest.webmanifest" && head.apple, "página sem manifesto ou ícone do iPhone");
  const m = await (await fetch(base + head.manifest)).json();
  expectTrue(m.name === "Coach Osmar" && m.display === "standalone" && m.start_url === "/", "manifesto incompleto");
  expectTrue(m.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable") && m.icons.some((i) => i.sizes === "192x192"), "faltam ícones");
  for (const src of [...m.icons.map((i) => i.src), head.apple]) {
    const [w, h] = await p.evaluate(async (src) => { const img = new Image(); img.src = src; await img.decode(); return [img.naturalWidth, img.naturalHeight]; }, src);
    const want = m.icons.find((i) => i.src === src)?.sizes ?? "180x180";
    expectTrue(`${w}x${h}` === want, `ícone ${src} com ${w}x${h}, esperado ${want}`);
  }
});

await scenario("iPhone: cartão ensina a instalar, 'Agora não' esconde, perfil mantém o botão", async (p) => {
  await go(p, "/hoje");
  const card = p.getByRole("region", { name: "Instalar o app" });
  await card.waitFor();
  await p.screenshot({ path: `${out}/instalar-cartao.png` });
  await card.getByRole("button", { name: "Instalar" }).click();
  const dlg = p.getByRole("dialog", { name: "Instalar no iPhone" });
  await dlg.getByText("Adicionar à Tela de Início").waitFor();
  await p.waitForTimeout(300); await axe(p);
  await p.screenshot({ path: `${out}/instalar-iphone.png` });
  await dlg.getByRole("button", { name: "Entendi" }).click();
  await dlg.waitFor({ state: "hidden" });
  await card.getByRole("button", { name: "Agora não" }).click();
  await card.waitFor({ state: "hidden" });
  await p.reload({ waitUntil: "networkidle" });
  await p.getByRole("heading", { name: "Meu Treino" }).waitFor();
  await p.waitForTimeout(500);
  expectTrue(!(await card.count()), "cartão voltou depois de 'Agora não'");
  await go(p, "/perfil");
  await p.getByRole("button", { name: "Instalar app no celular" }).click();
  await p.getByRole("dialog", { name: "Instalar no iPhone" }).waitFor();
}, { ua: IPHONE });

await scenario("Android: botão Instalar abre a instalação do navegador", async (p) => {
  await go(p, "/hoje");
  await p.getByRole("heading", { name: "Meu Treino" }).waitFor();
  await p.evaluate(() => { // o Chrome dispara este aviso quando o app pode ser instalado
    const e = new Event("beforeinstallprompt", { cancelable: true });
    e.prompt = async () => { window.__pediu = true; };
    e.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(e);
  });
  const card = p.getByRole("region", { name: "Instalar o app" });
  await card.getByRole("button", { name: "Instalar" }).click();
  await p.getByText("Pronto! O app está na sua tela inicial.").waitFor();
  expectTrue(await p.evaluate(() => window.__pediu === true), "não abriu a instalação do navegador");
  await card.waitFor({ state: "hidden" });
}, { ua: ANDROID });

await scenario("app já instalado: sem cartão; personal abre direto no painel", async (p) => {
  await go(p, "/hoje");
  await p.getByRole("heading", { name: "Meu Treino" }).waitFor();
  await p.waitForTimeout(500);
  expectTrue(!(await p.getByRole("region", { name: "Instalar o app" }).count()), "cartão aparece com o app já instalado");
  await p.evaluate(() => { localStorage.setItem("coach-osmar:conta", "personal"); sessionStorage.clear(); });
  await go(p, "/");
  await p.waitForURL(/\/admin$/);
  await p.getByRole("link", { name: /App do aluno|Ver app do aluno/ }).first().click(); // depois de aberto, o app do aluno continua acessível
  await p.waitForURL(/\/hoje$/);
  await p.getByRole("heading", { name: "Meu Treino" }).waitFor();
}, { ua: IPHONE, init: () => { Object.defineProperty(navigator, "standalone", { value: true }); } });

await scenario("links de convite: cortado x já usado", async (p) => {
  for (const path of ["/personal#abc123", "/convite#abc123"]) {
    await go(p, path);
    await p.getByText("Link incompleto").waitFor();
    await p.getByText("chegou cortado").waitFor();
  }
  await go(p, "/nova-senha#abc123");
  await p.getByText("chegou cortado").waitFor();
  await p.route("**/rest/v1/rpc/ver_convite*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  const code = "a".repeat(64);
  await go(p, `/personal#${code}`);
  await p.getByRole("heading", { name: "Este convite já foi usado" }).waitFor();
  await p.waitForTimeout(300); await axe(p);
  await p.screenshot({ path: `${out}/convite-usado.png` });
  await p.getByRole("button", { name: "Entrar" }).click();
  await p.waitForURL(/\/entrar$/);
  await p.getByRole("heading", { name: "Entrar" }).waitFor();
  await p.waitForTimeout(1500); // deixa a página terminar de abrir antes de sair (o Firefox cancela no meio)
  await go(p, `/convite#${code}`);
  await p.getByRole("heading", { name: "Este convite já foi usado" }).waitFor();
});

await scenario("versão publicada: abre sem internet depois da primeira visita", async (p, ctx) => {
  await go(p, "/hoje");
  const dev = /\/@id\/|@vite\/client/.test(await (await fetch(base + "/hoje")).text());
  if (dev) return "pulado: servidor de desenvolvimento, sem service worker";
  const ready = await p.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => "ok"), new Promise((r) => setTimeout(() => r("não registrou"), 15000))]));
  expectTrue(ready === "ok", "service worker " + ready);
  await p.reload({ waitUntil: "networkidle" }); // agora já passa pelo service worker e guarda a página
  await p.getByRole("heading", { name: "Meu Treino" }).waitFor();
  expectTrue(await p.evaluate(() => !!navigator.serviceWorker.controller), "service worker não controla a página");
  await p.waitForTimeout(1500); // termina de guardar
  await ctx.setOffline(true);
  await p.reload({ waitUntil: "load" });
  await p.getByRole("heading", { name: "Meu Treino" }).waitFor({ timeout: 15000 });
  await p.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: "Atividades" }).click();
  await p.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 15000 });
  await ctx.setOffline(false);
  return "service worker ativo";
});

await b.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} cenários ok`);
process.exit(results.every(Boolean) ? 0 : 1);
