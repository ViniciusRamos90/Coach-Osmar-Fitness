// Login do personal (Supabase de mentira, nada sai do computador): trancado, senha errada, aluno barrado, personal entra, sair.
import { readFileSync } from "node:fs";
import { launch, mobileContext } from "./_browser.mjs";
const [base, out = "e2e-out"] = process.argv.slice(2);
const b = await launch();
const ctx = await mobileContext(b);
await ctx.addInitScript(() => localStorage.setItem("coach-osmar:login-painel", "1"));
const PEOPLE = { "coach@exemplo.com": "11111111-1111-1111-1111-111111111111", "aluno@exemplo.com": "22222222-2222-2222-2222-222222222222" };
let dbDown = false, newPassword = null, recover = null;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (sub) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.c2ln`;
const user = (id, email) => ({ id, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
await ctx.route(/supabase\.co/, async (route) => {
  const r = route.request(), u = new URL(r.url());
  const send = (status, body) => route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
  if (r.method() === "OPTIONS") return send(200, {});
  const bearer = (r.headers()["authorization"] ?? "").split(".")[1];
  const sub = bearer ? JSON.parse(Buffer.from(bearer, "base64url").toString()).sub : null;
  if (u.pathname.endsWith("/token")) {
    const { email, password } = r.postDataJSON();
    if (!PEOPLE[email] || password !== "senha-certa") return send(400, { code: "invalid_credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" });
    return send(200, { access_token: token(PEOPLE[email]), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: user(PEOPLE[email], email) });
  }
  if (u.pathname.endsWith("/recover")) { recover = { body: r.postDataJSON(), to: u.searchParams.get("redirect_to") }; return send(200, {}); }
  if (u.pathname.endsWith("/user")) {
    if (r.method() === "PUT") newPassword = r.postDataJSON().password;
    return send(200, user(PEOPLE["coach@exemplo.com"], "coach@exemplo.com"));
  }
  if (u.pathname.endsWith("/logout")) return send(204, {});
  if (u.pathname.endsWith("/personais")) return dbDown ? send(500, { message: "fora do ar" }) : send(200, sub === PEOPLE["coach@exemplo.com"] ? [{ user_id: sub }] : []);
  return send(404, {});
});
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
const step = async (name, fn) => {
  try { await fn(); console.log("ok   " + name); }
  catch (e) { console.log("FAIL " + name + ": " + e.message.split("\n")[0]); await p.screenshot({ path: `${out}/login-fail.png` }); await b.close(); process.exit(1); }
};
const expectTrue = (c, m) => { if (!c) throw new Error(m); };
const signIn = async (email, password) => {
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha").fill(password);
  await p.getByRole("button", { name: "Entrar", exact: true }).click();
};
await step("painel trancado sem conta (todas as telas)", async () => {
  for (const path of ["/admin", "/admin/treinos", "/admin/treinos/qualquer"]) {
    await p.goto(base + path, { waitUntil: "networkidle" });
    await p.getByRole("heading", { name: "Painel do personal" }).waitFor();
    expectTrue((await p.getByRole("navigation", { name: "Painel do personal" }).count()) === 0, "painel apareceu em " + path);
  }
  expectTrue(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "conteúdo saindo da tela");
  await p.screenshot({ path: `${out}/login.png` });
});
await step("login sem violações graves de acessibilidade", async () => {
  await p.addScriptTag({ content: readFileSync("node_modules/axe-core/axe.min.js", "utf8") });
  const v = await p.evaluate(async () => (await window.axe.run()).violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => x.id));
  expectTrue(!v.length, v.join(", "));
});
await step("campos vazios e senha errada mostram aviso", async () => {
  await p.getByRole("button", { name: "Entrar", exact: true }).click();
  await p.getByRole("alert").filter({ hasText: "e-mail válido" }).waitFor();
  await signIn("coach@exemplo.com", "errada");
  await p.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos." }).waitFor();
});
await step("conta que não é do personal é barrada", async () => {
  await signIn("aluno@exemplo.com", "senha-certa");
  await p.getByRole("heading", { name: "Acesso não permitido" }).waitFor();
  expectTrue((await p.getByRole("navigation", { name: "Painel do personal" }).count()) === 0, "aluno viu o painel");
  await p.getByRole("button", { name: "Entrar com outra conta" }).click();
});
await step("esqueci a senha envia o link para a tela certa", async () => {
  await p.getByRole("button", { name: "Esqueci a senha" }).click();
  await p.getByLabel("E-mail").fill("coach@exemplo.com");
  await p.getByRole("button", { name: "Enviar link" }).click();
  await p.getByRole("status").filter({ hasText: "Se houver uma conta" }).waitFor();
  expectTrue(recover?.body.email === "coach@exemplo.com" && recover.to === new URL(base).origin + "/reset-password", JSON.stringify(recover));
  await p.getByRole("button", { name: "Voltar" }).click();
});
await step("personal entra e continua logado ao recarregar", async () => {
  await signIn("coach@exemplo.com", "senha-certa");
  await p.getByRole("navigation", { name: "Painel do personal" }).first().waitFor({ state: "attached" });
  await p.reload({ waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Sair" }).waitFor();
});
await step("banco fora do ar: avisa e não abre o painel", async () => {
  dbDown = true;
  await p.reload({ waitUntil: "networkidle" });
  await p.getByRole("heading", { name: "Não foi possível abrir o painel" }).waitFor({ timeout: 40000 });
  dbDown = false;
  await p.getByRole("button", { name: "Tentar de novo" }).click();
  await p.getByRole("button", { name: "Sair" }).waitFor();
});
await step("sair tranca o painel de novo", async () => {
  await p.getByRole("button", { name: "Sair" }).click();
  await p.getByLabel("Senha").waitFor();
  await p.reload({ waitUntil: "networkidle" });
  await p.getByLabel("Senha").waitFor();
});
await step("nova senha: link vencido avisa; link válido salva", async () => {
  await p.goto(base + "/reset-password", { waitUntil: "networkidle" });
  await p.getByText("Link inválido ou vencido").waitFor();
  const q = await ctx.newPage();
  await q.goto(`${base}/reset-password#access_token=${token(PEOPLE["coach@exemplo.com"])}&refresh_token=r&expires_in=3600&token_type=bearer&type=recovery`, { waitUntil: "networkidle" });
  await q.getByLabel("Nova senha", { exact: true }).fill("nova-senha-1");
  await q.getByLabel("Repita a nova senha").fill("diferente");
  await q.getByRole("button", { name: "Salvar senha" }).click();
  await q.getByRole("alert").filter({ hasText: "não são iguais" }).waitFor();
  await q.getByLabel("Repita a nova senha").fill("nova-senha-1");
  await q.getByRole("button", { name: "Salvar senha" }).click();
  await q.getByRole("button", { name: "Sair" }).waitFor();
  expectTrue(newPassword === "nova-senha-1", "senha enviada: " + newPassword);
});
await step("app do aluno continua abrindo sem login", async () => {
  await p.goto(base + "/hoje", { waitUntil: "networkidle" });
  expectTrue((await p.getByLabel("Senha").count()) === 0, "pediu senha ao aluno");
});
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await b.close();
