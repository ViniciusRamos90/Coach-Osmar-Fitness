// Contas de ponta a ponta: dono, personal e aluno entram por link. O Supabase é imitado aqui, mas o banco é de verdade
// (Postgres local com os arquivos de supabase/migrations e as mesmas regras de acesso). Nada sai do computador.
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { launch, mobileContext, desktopContext, ENGINE } from "./_browser.mjs";

const [base, out = "e2e-out"] = process.argv.slice(2);
const pg = new PGlite({ extensions: { pgcrypto } });
await pg.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
create table auth.users(id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz, encrypted_password text, updated_at timestamptz);
create table auth.sessions(id serial primary key, user_id uuid);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
for (const f of readdirSync("supabase/migrations").sort()) await pg.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));

const lit = (v) => (v === null ? "null" : "'" + (typeof v === "object" ? JSON.stringify(v) : String(v)).replace(/'/g, "''") + "'");
const ident = (v) => { if (!/^[a-z_]+$/.test(v)) throw new Error("nome " + v); return v; };
let lock = Promise.resolve();
/** Roda como a pessoa logada (ou sem conta), com as regras de acesso valendo. Uma chamada por vez. */
const as = (uid, sql) => (lock = lock.then(async () => {
  await pg.exec("begin");
  try {
    await pg.exec(`select set_config('t.uid','${uid ?? ""}',true); set local role ${uid ? "authenticated" : "anon"}`);
    const r = await pg.query(sql);
    await pg.exec("commit");
    return { rows: r.rows };
  } catch (e) { await pg.exec("rollback"); return { error: { message: e.message, code: e.code } }; }
}));
const admin = async (sql) => (await (lock = lock.then(() => pg.query(sql)))).rows;

let down = false;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const session = (u) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, role: "authenticated", exp })}.c2ln`, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: exp,
    user: { id: u.id, email: u.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" } };
};
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
async function backend(route) {
  const r = route.request(), u = new URL(r.url()), last = u.pathname.split("/").pop();
  const send = (status, body) => route.fulfill({ status, headers: cors, contentType: "application/json", body: status === 204 ? "" : JSON.stringify(body) });
  if (r.method() === "OPTIONS") return send(200, {});
  if (down) return send(500, { message: "fora do ar" });
  const jwt = (r.headers()["authorization"] ?? "").split(".")[1];
  const uid = jwt ? JSON.parse(Buffer.from(jwt, "base64url").toString()).sub : null;
  const body = () => r.postDataJSON() ?? {};
  if (u.pathname.startsWith("/auth/")) {
    if (last === "signup") {
      const { email, password } = body();
      if ((await admin(`select 1 from auth.users where email = ${lit(email)}`)).length) return send(422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
      return send(200, session((await admin(`insert into auth.users(email,email_confirmed_at,encrypted_password) values(${lit(email)},now(),extensions.crypt(${lit(password)},extensions.gen_salt('bf',4))) returning id,email`))[0]));
    }
    if (last === "token") {
      const { email, password } = body();
      const found = (await admin(`select id,email from auth.users where email = ${lit(email)} and encrypted_password = extensions.crypt(${lit(password)}, encrypted_password)`))[0];
      return found ? send(200, session(found)) : send(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    return last === "logout" ? send(204) : send(404, {});
  }
  let res, scalar = false;
  if (u.pathname.includes("/rpc/")) {
    const fn = ident(last);
    scalar = !(await admin(`select proretset s from pg_proc where proname = ${lit(fn)} and pronamespace = 'public'::regnamespace`))[0]?.s;
    res = await as(uid, `select * from public.${fn}(${Object.entries(body()).map(([k, v]) => `${ident(k)} => ${lit(v)}`).join(", ")})`);
    if (!res.error && scalar) return send(200, Object.values(res.rows[0])[0]);
  } else {
    const t = `public.${ident(last)}`;
    const where = [...u.searchParams].filter(([k]) => k !== "select").map(([k, v]) => `${ident(k)} = ${lit(v.replace(/^eq\./, ""))}`).join(" and ") || "true";
    const embed = /,series_feitas\(\*\)/.test(u.searchParams.get("select") ?? "");
    if (embed) { res = await as(uid, `select t.*, (select coalesce(jsonb_agg(s), '[]') from public.series_feitas s where s.treino_id = t.id) series_feitas from ${t} t where ${where}`); return res.error ? send(400, res.error) : send(200, res.rows); }
    const cols = (u.searchParams.get("select") ?? "*").split(",").map((c) => (c === "*" ? c : ident(c))).join(",");
    const m = r.method(), v = m === "GET" || m === "DELETE" ? {} : body();
    res = await as(uid, m === "GET" ? `select ${cols} from ${t} where ${where}`
      : m === "POST" ? `insert into ${t}(${Object.keys(v).map(ident)}) values(${Object.values(v).map(lit)})`
      : m === "PATCH" ? `update ${t} set ${Object.entries(v).map(([k, x]) => `${ident(k)} = ${lit(x)}`)} where ${where}`
      : `delete from ${t} where ${where}`);
  }
  if (res.error) return send(400, res.error);
  return send(200, res.rows);
}

const b = await launch();
const errors = [];
const person = async (make = mobileContext) => {
  // banco simulado: o service worker do app fica de fora, senão o WebKit manda pedidos direto ao banco real
  // (o service worker nunca toca no banco; ele é testado em instalar.mjs)
  const ctx = await make(b, { serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    if (location.protocol === "about:") return;
    localStorage.setItem("coach-osmar:login-painel", "1");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied = t; } } });
  });
  await ctx.route(/supabase\.co/, backend);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => { if (!/due to access control checks/.test(String(e))) errors.push(String(e)); }); // aviso do WebKit ao trocar de página no meio de um pedido
  return p;
};
let current;
const step = async (name, p, fn) => {
  current = p;
  try { await fn(p); console.log("ok   " + name); }
  catch (e) { console.log("FAIL " + name + ": " + e.message.split("\n").slice(0, 3).join(" ")); await current.screenshot({ path: `${out}/login-fail.png` }); await b.close(); process.exit(1); }
};
const expectTrue = (c, m) => { if (!c) throw new Error(m); };
const fits = async (p) => expectTrue(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "conteúdo saindo da tela");
// No Firefox de teste, a regra "aria-dialog-name" derruba a página (defeito da ferramenta, não do app); Chrome e Safari a verificam.
const axe = async (p) => {
  await p.addScriptTag({ content: readFileSync("node_modules/axe-core/axe.min.js", "utf8") });
  const v = await p.evaluate(async (ff) => (await window.axe.run({ exclude: [["[data-sonner-toaster]"]] }, ff ? { rules: { "aria-dialog-name": { enabled: false } } } : {})).violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} ${x.nodes[0]?.target}`), ENGINE === "firefox");
  expectTrue(!v.length, "acessibilidade: " + v.join(", "));
};
const go = (p, path) => p.goto(path.startsWith("http") ? path : base + path, { waitUntil: "networkidle" });
const create = async (p, v, label = "Criar minha conta") => {
  if (v.name) await p.getByLabel("Seu nome").fill(v.name);
  await p.getByLabel("E-mail").fill(v.email);
  await p.getByLabel("Crie uma senha").fill(v.password);
  await p.getByLabel("Repita a senha").fill(v.again ?? v.password);
  await p.getByRole("button", { name: label }).click();
};
const signIn = async (p, email, password) => {
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha").fill(password);
  await p.getByRole("button", { name: "Entrar", exact: true }).click();
};
const copied = async (p) => { await p.getByRole("button", { name: "Copiar link" }).click(); await p.waitForFunction(() => !!window.__copied); return p.evaluate(() => { const c = window.__copied; window.__copied = null; return c; }); };
const alertText = (p, t) => p.getByRole("alert").filter({ hasText: t }).waitFor();
const inPanel = (p) => p.getByRole("button", { name: "Sair" }).filter({ visible: true }).waitFor();

const owner = await person(desktopContext), coach = await person(), other = await person(desktopContext), ana = await person(), stranger = await person();
const ownerLink = (await admin(`select privado.link_de_dono(${lit(base)}) l`))[0].l;
let coachLink, anaLink, resetLink;

await step("sem conta: painel trancado e app do aluno pede para entrar", stranger, async (p) => {
  for (const path of ["/admin", "/admin/treinos", "/admin/personals", "/admin/marca"]) {
    await go(p, path);
    await p.getByRole("heading", { name: "Painel do personal" }).waitFor();
    expectTrue((await p.getByRole("navigation", { name: "Painel do personal" }).count()) === 0, "painel apareceu em " + path);
  }
  for (const path of ["/hoje", "/exercicios", "/corpo", "/perfil", "/treino"]) { await go(p, path); await p.waitForURL(/\/entrar$/); }
  await fits(p); await axe(p);
  await p.screenshot({ path: `${out}/conta-entrar.png` });
});
await step("senha errada, campos vazios e conta sem convite", stranger, async (p) => {
  await p.getByRole("button", { name: "Entrar", exact: true }).click();
  await alertText(p, "e-mail válido");
  await signIn(p, "ninguem@exemplo.com", "qualquer-uma");
  await alertText(p, "E-mail ou senha incorretos.");
  await admin("insert into auth.users(email,email_confirmed_at,encrypted_password) values('intruso@exemplo.com',now(),extensions.crypt('senha-intruso',extensions.gen_salt('bf',4)))");
  await signIn(p, "intruso@exemplo.com", "senha-intruso");
  await alertText(p, "não tem convite");
  await go(p, "/admin");
  await signIn(p, "intruso@exemplo.com", "senha-intruso");
  await p.getByRole("heading", { name: "Acesso não permitido" }).waitFor();
  for (const path of ["/personal#" + "0".repeat(64), "/convite#" + "0".repeat(64)]) { await p.goto("about:blank"); await go(p, path); await p.getByRole("heading", { name: "Este convite já foi usado" }).waitFor(); }
  await p.goto("about:blank"); await go(p, "/personal"); await p.getByRole("heading", { name: "Link incompleto" }).waitFor();
});
await step("dono cria a conta pelo link e vê a área dele", owner, async (p) => {
  await go(p, ownerLink);
  await create(p, { name: "Dona do App", email: "dono@exemplo.com", password: "senha-do-dono", again: "diferente" });
  await alertText(p, "não são iguais");
  await create(p, { name: "Dona do App", email: "dono@exemplo.com", password: "curta" });
  await alertText(p, "8 caracteres");
  await create(p, { name: "Dona do App", email: "dono@exemplo.com", password: "senha-do-dono" });
  await inPanel(p);
  expectTrue(!p.url().includes("#"), "código continuou no endereço");
  await p.getByRole("link", { name: "Personals" }).click();
  await p.getByRole("listitem", { name: "Dona do App" }).waitFor();
});
await step("dono gera convite de personal; link usado não vale de novo", owner, async (p) => {
  await p.getByRole("button", { name: "Convidar personal" }).click();
  await p.getByLabel("Nome da marca (opcional)").fill("Coach Exemplo");
  await p.getByRole("button", { name: "Usar a logo do app" }).click();
  await p.getByRole("dialog").getByRole("img", { name: "Coach Exemplo" }).waitFor();
  await p.waitForTimeout(300); await axe(p);
  await p.screenshot({ path: `${out}/conta-convite-marca.png` });
  await p.getByRole("button", { name: "Gerar link" }).click();
  await p.getByText("A conta já vem com a marca Coach Exemplo.").waitFor();
  coachLink = await copied(p);
  expectTrue(/\/personal#[0-9a-f]{64}$/.test(coachLink), coachLink);
  await p.waitForTimeout(300); await axe(p);
  await p.keyboard.press("Escape");
  await stranger.goto("about:blank"); await go(stranger, ownerLink);
  await stranger.getByRole("heading", { name: "Este convite já foi usado" }).waitFor();
});
await step("personal cria a conta no celular, sem área do dono", coach, async (p) => {
  await go(p, coachLink);
  await fits(p); await axe(p);
  await p.screenshot({ path: `${out}/conta-personal.png` });
  await p.getByText("Sua conta já vem com a marca").waitFor();
  await p.getByRole("img", { name: "Coach Exemplo" }).waitFor();
  await create(p, { name: "Carla Forte", email: "carla@exemplo.com", password: "senha-da-carla" });
  await inPanel(p);
  await p.locator("header").getByRole("img", { name: "Coach Exemplo" }).waitFor(); // marca pronta, sem configurar nada
  expectTrue((await admin("select length(logo) n from personais where marca = 'Coach Exemplo'"))[0]?.n > 1000, "logo não veio no convite");
  expectTrue((await p.getByRole("link", { name: "Personals" }).count()) === 0, "personal viu a área do dono");
  await fits(p);
  await go(p, "/admin/personals");
  await p.getByText("Só o dono do app abre esta tela.").waitFor();
});
await step("personal põe nome da marca e logo; logo aparece no painel", coach, async (p) => {
  await p.getByRole("link", { name: "Marca" }).filter({ visible: true }).click();
  await p.getByLabel("Nome da marca").fill("Estúdio Forte");
  await p.locator('input[type="file"]').setInputFiles("public/body/frente.webp");
  await p.getByRole("button", { name: "Tirar logo" }).waitFor();
  await fits(p); await axe(p);
  await p.screenshot({ path: `${out}/conta-marca.png`, fullPage: true });
  await p.getByRole("button", { name: "Salvar" }).click();
  await p.getByText("Marca salva").waitFor();
  await p.reload({ waitUntil: "networkidle" });
  await p.locator("header").getByRole("img", { name: "Estúdio Forte" }).waitFor();
  const size = (await admin("select length(logo) n from personais where marca = 'Estúdio Forte'"))[0].n;
  expectTrue(size > 1000 && size <= 300000, "logo com " + size);
});
await step("personal cadastra aluno só com o nome e copia o link", coach, async (p) => {
  await go(p, "/admin");
  await p.getByRole("button", { name: "Novo aluno" }).first().click();
  expectTrue((await p.getByLabel("E-mail").count()) === 0, "pediu e-mail do aluno");
  await p.getByLabel("Nome").fill("Ana Lima");
  await p.getByRole("button", { name: "Salvar" }).click();
  await p.getByText("Estúdio Forte convidou você").waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}/conta-convite-aluno.png` });
  anaLink = await copied(p);
  expectTrue(/\/convite#[0-9a-f]{64}$/.test(anaLink), anaLink);
  await p.keyboard.press("Escape");
  await p.getByRole("listitem", { name: "Ana Lima" }).getByRole("button", { name: "Convidar" }).click();
  expectTrue((await copied(p)) === anaLink, "abrir de novo cancelou o link já enviado");
  await p.keyboard.press("Escape");
});
await step("aluna abre o convite com a marca, cria a conta e responde uma vez", ana, async (p) => {
  await go(p, anaLink);
  await p.getByRole("heading", { name: "Olá, Ana!" }).waitFor();
  await p.getByRole("img", { name: "Estúdio Forte" }).waitFor();
  await fits(p); await axe(p);
  await p.screenshot({ path: `${out}/conta-aluna.png` });
  await create(p, { email: "ana@exemplo.com", password: "senha-da-ana" });
  await p.waitForURL(/\/hoje$/);
  await p.getByRole("progressbar", { name: "Progresso do questionário" }).waitFor();
  await p.evaluate(() => localStorage.setItem("coach-osmar:anamnese:local", JSON.stringify({ goal: "ganhar", challenge: "x", focus: "x", experience: "x", gym: "x", cardio: true, days: [0], time: "19:00", sex: "m", birth: "1990-01-01", heightCm: 170, weightKg: 70, targetKg: 68, completedAt: "2026-12-01T00:00:00Z" })));
  await p.reload({ waitUntil: "networkidle" });
  await p.getByRole("heading", { level: 1 }).first().waitFor();
  await p.locator("header").getByRole("img", { name: "Estúdio Forte" }).waitFor();
  for (let i = 0; i < 20 && !(await admin("select 1 from alunos where questionario is not null")).length; i++) await p.waitForTimeout(250);
  const row = (await admin("select email, altura_cm::float h, questionario->>'goal' g from alunos where nome = 'Ana Lima'"))[0];
  expectTrue(row.email === "ana@exemplo.com" && row.h === 170 && row.g === "ganhar", JSON.stringify(row));
});
await step("aluna não vê o painel; link dela não vale de novo", ana, async (p) => {
  await go(p, "/perfil");
  expectTrue((await p.getByRole("link", { name: /Painel do personal/ }).count()) === 0, "atalho do painel para aluna");
  await go(p, "/admin");
  await p.getByRole("heading", { name: "Acesso não permitido" }).waitFor();
  await stranger.goto("about:blank"); await go(stranger, anaLink);
  await stranger.getByRole("heading", { name: "Este convite já foi usado" }).waitFor();
});
const until = async (fn, what) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error("não aconteceu: " + what); };
await step("personal monta o treino e ele chega ao celular da aluna", coach, async (p) => {
  await go(p, "/admin");
  await p.getByRole("listitem", { name: "Ana Lima" }).getByRole("button", { name: "Montar treino" }).click();
  await p.waitForURL(/treinos\/.+/);
  await p.getByRole("button", { name: "Adicionar exercício" }).first().click();
  await p.getByRole("dialog").getByLabel("Buscar exercício na biblioteca").fill("supino reto");
  await p.getByRole("dialog").locator("li button").first().click();
  await p.keyboard.press("Escape");
  await until(async () => (await admin("select 1 from exercicios_plano")).length === 1, "treino no banco");
  await go(ana, "/hoje");
  await ana.getByText(/Treino de Ana/).first().waitFor();
  await go(ana, "/exercicios");
  await ana.getByRole("button", { name: /^Todos ?1 exercício$/ }).waitFor();
});
await step("aluna treina sem servidor; quando volta, tudo vai para o banco", ana, async (p) => {
  await go(p, "/hoje");
  down = true;
  await p.getByRole("button", { name: "Iniciar", exact: true }).click();
  await p.waitForURL(/\/treino$/);
  await p.getByLabel(/Carga série 1/).first().fill("42,5");
  await p.getByLabel("Concluir série 1").first().click();
  await p.getByRole("button", { name: "Pular descanso" }).click();
  await p.getByRole("button", { name: "Concluir treino" }).click();
  await p.getByRole("button", { name: "Concluir", exact: true }).click();
  await p.waitForURL(/\/hoje$/);
  expectTrue(!(await admin("select 1 from series_feitas")).length, "foi para o banco com servidor fora");
  down = false;
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await until(async () => (await admin("select 1 from series_feitas where carga = 42.5")).length === 1 && (await admin("select 1 from treinos_feitos where situacao = 'completed'")).length === 1, "treino feito no banco");
  await go(p, "/corpo");
  await p.getByRole("button", { name: "Registrar peso ou medidas" }).click();
  await p.getByLabel("Peso (kg)").fill("69,5");
  await p.getByRole("button", { name: "Salvar medidas" }).click();
  await until(async () => (await admin("select 1 from medidas where peso_kg = 69.5")).length === 1, "peso no banco");
  await go(p, "/perfil");
  await p.getByText("Dados salvos na sua conta.").waitFor();
  expectTrue((await p.getByRole("button", { name: "Restaurar dados iniciais" }).count()) === 0, "dados de demonstração com conta");
});
await step("aluna toca no dia de hoje e vê o que treinou", ana, async (p) => {
  await go(p, "/hoje");
  await p.getByRole("button", { name: /: treinou A$/ }).click();
  await p.getByRole("dialog").getByText("Você treinou: Treino A.").waitFor();
  await p.getByRole("dialog").getByText(/× 42.5 kg/).waitFor();
  await p.keyboard.press("Escape");
});
await step("personal vê a evolução da aluna; outro personal não", coach, async (p) => {
  await go(p, "/admin");
  await p.getByRole("listitem", { name: "Ana Lima" }).getByRole("link", { name: "Ver evolução" }).click();
  await p.getByRole("region", { name: "Resumo" }).getByText("Hoje").waitFor();
  await p.getByText("Primeiro registro:").waitFor();
  await p.getByText("42,5 kg").first().waitFor();
  await p.getByText(/Peso 69,5 kg/).waitFor();
  expectTrue(/^\d{2}\/\d{2}\/\d{4} Peso/.test(await p.getByRole("listitem").filter({ hasText: "Peso 69,5 kg" }).innerText()), "data da medida estranha");
  await p.waitForTimeout(400);
  await fits(p); await axe(p);
  await p.screenshot({ path: `${out}/evolucao.png`, fullPage: true });
  await p.getByRole("region", { name: "Treinos feitos" }).getByRole("button").first().click();
  await p.getByRole("dialog").getByText(/× 42.5 kg/).waitFor();
  await p.keyboard.press("Escape");
  const url = p.url();
  await go(owner, url);
  await owner.getByText("Este aluno ainda não fez nenhum treino.").waitFor(); // o banco não entrega nada
  expectTrue((await owner.getByText("42,5").count()) === 0, "dono viu a carga da aluna");
});
await step("personal edita o treino e a mudança chega; em outro computador ele vê tudo", coach, async (p) => {
  await go(p, "/admin/treinos");
  await p.getByRole("link", { name: /Treino de Ana/ }).first().click();
  await p.getByLabel("Nome do treino", { exact: true }).fill("Treino novo da Ana");
  await until(async () => (await admin("select 1 from planos where nome = 'Treino novo da Ana'")).length === 1, "nome no banco");
  await go(ana, "/hoje");
  await ana.getByText(/Treino novo da Ana/).first().waitFor();
  const pc = (current = await person(desktopContext));
  await go(pc, "/admin");
  await signIn(pc, "carla@exemplo.com", "senha-da-carla");
  await pc.getByRole("listitem", { name: "Ana Lima" }).getByText("Treino novo da Ana").waitFor();
  expectTrue((await pc.getByText("Aluno deste aparelho").count()) === 0, "aluno do aparelho no painel com conta");
  // sair limpa o computador; outra conta não vê nada
  await pc.getByRole("button", { name: "Sair" }).filter({ visible: true }).click();
  await pc.getByLabel("Senha").waitFor();
  const left = await pc.evaluate(() => new Promise((res) => { const r = indexedDB.open("treino-local"); r.onsuccess = () => { const q = r.result.transaction("students").objectStore("students").getAll(); q.onsuccess = () => res(q.result.filter((s) => s.id !== "local").length); }; }));
  expectTrue(left === 0, "dados ficaram no computador");
  await signIn(pc, "dono@exemplo.com", "senha-do-dono");
  await inPanel(pc);
  await pc.waitForTimeout(800);
  expectTrue((await pc.getByText("Ana Lima").count()) === 0, "outra conta viu a aluna");
  expectTrue((await admin("select 1 from alunos")).length === 1, "sair apagou no servidor");
});
await step("servidor fora do ar: aluna abre o app; personal vê aviso", ana, async (p) => {
  down = true;
  await go(p, "/hoje");
  await p.getByRole("navigation", { name: "Navegação principal" }).waitFor();
  await go(coach, "/admin");
  await coach.getByRole("heading", { name: "Não foi possível abrir o painel" }).waitFor({ timeout: 40000 });
  down = false;
  await coach.getByRole("button", { name: "Tentar de novo" }).click();
  await inPanel(coach);
});
await step("personal gera link de nova senha; aluna troca e entra em outro celular", coach, async (p) => {
  await p.getByRole("button", { name: "Opções de Ana Lima" }).click();
  await p.getByRole("menuitem", { name: /convite/i }).click();
  await p.getByText("Este aluno já fez o cadastro.").waitFor();
  await p.getByRole("button", { name: "Gerar link de nova senha" }).click();
  resetLink = await copied(p);
  await p.keyboard.press("Escape");
  const phone = (current = await person());
  await go(phone, resetLink);
  await axe(phone);
  await phone.getByLabel("Nova senha", { exact: true }).fill("senha-nova-ana");
  await phone.getByLabel("Repita a nova senha").fill("senha-nova-ana");
  await phone.getByRole("button", { name: "Salvar senha" }).click();
  await phone.waitForURL(/\/entrar$/);
  await signIn(phone, "ana@exemplo.com", "senha-da-ana");
  await alertText(phone, "incorretos");
  await signIn(phone, "ana@exemplo.com", "senha-nova-ana");
  await phone.waitForURL(/\/hoje$/);
  await phone.getByRole("navigation", { name: "Navegação principal" }).waitFor();
  await phone.waitForLoadState("networkidle");
  await phone.waitForTimeout(1500); // deixa a tela terminar de baixar, como uma pessoa faria
  await go(phone, "/atividades");
  await phone.getByText(/Treino de Ana/).first().waitFor(); // histórico veio junto
  await phone.getByRole("navigation", { name: "Navegação principal" }).waitFor(); // questionário já respondido não volta
  await go(phone, "/perfil");
  await phone.getByRole("button", { name: "Sair da conta" }).click();
  await phone.waitForURL(/\/entrar$/);
  await phone.getByLabel("Senha").waitFor();
  await phone.waitForLoadState("networkidle");
  await phone.waitForTimeout(1500);
  await phone.goto("about:blank"); await go(phone, resetLink);
  await phone.getByLabel("Nova senha", { exact: true }).fill("outra-senha-1");
  await phone.getByLabel("Repita a nova senha").fill("outra-senha-1");
  await phone.getByRole("button", { name: "Salvar senha" }).click();
  await alertText(phone, "Link inválido ou vencido");
});
await step("dono bloqueia e desbloqueia personal", owner, async (p) => {
  await go(p, "/admin/personals");
  const card = p.getByRole("listitem", { name: "Carla Forte" });
  await card.waitFor();
  await p.screenshot({ path: `${out}/conta-dono.png` });
  await card.getByRole("button", { name: "Bloquear", exact: true }).click();
  await p.getByRole("alertdialog").getByRole("button", { name: "Bloquear" }).click();
  await card.getByRole("button", { name: "Desbloquear" }).waitFor();
  await go(coach, "/admin");
  await coach.getByText("Esta conta está bloqueada.").waitFor();
  await card.getByRole("button", { name: "Desbloquear" }).click();
  await card.getByRole("button", { name: "Bloquear", exact: true }).waitFor();
  await coach.reload({ waitUntil: "networkidle" });
  await inPanel(coach);
});
await step("outro personal não vê a aluna; remover aluna apaga a conta dela no app", other, async (p) => {
  const code = (await as((await admin("select user_id from donos"))[0].user_id, "select convidar_personal() c")).rows[0].c;
  await go(p, "/personal#" + code);
  await create(p, { name: "Outro", email: "outro@exemplo.com", password: "senha-do-outro" });
  await inPanel(p);
  expectTrue((await p.getByText("Ana Lima").count()) === 0, "outro personal viu a aluna");
  await coach.getByRole("button", { name: "Opções de Ana Lima" }).click();
  await coach.getByRole("menuitem", { name: "Remover aluno" }).click();
  await coach.getByRole("alertdialog").getByRole("button", { name: "Remover" }).click();
  await coach.getByRole("listitem", { name: "Ana Lima" }).waitFor({ state: "detached" });
  expectTrue(!(await admin("select 1 from alunos")).length, "aluna continuou no banco");
});
await step("sair tranca o painel", coach, async (p) => {
  await p.getByRole("button", { name: "Sair" }).filter({ visible: true }).click();
  await p.getByLabel("Senha").waitFor();
  await p.reload({ waitUntil: "networkidle" });
  await p.getByLabel("Senha").waitFor();
});
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await b.close();
process.exit(0);
