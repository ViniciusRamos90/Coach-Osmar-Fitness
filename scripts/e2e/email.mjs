// Envio automático do convite: o app manda o e-mail de verdade (para um servidor de e-mail falso local)
// com destinatário, assunto e o link de cadastro; e, se o envio falhar, NÃO marca como enviado.
// Sobe sozinho: servidor de e-mail falso (2526) + app em modo desenvolvimento (5182) configurado para usá-lo.
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const out = process.argv[2] ?? "e2e-out";
mkdirSync(out, { recursive: true });
const MAILS = `${out}/emails.json`;
const BASE = "http://localhost:5182";
const kill = (p) => { if (!p) return; if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" }); else p.kill(); };
const up = async () => { try { return (await fetch(BASE + "/admin")).ok; } catch { return false; } };

let sink = spawn(process.execPath, ["scripts/e2e/smtp-sink.mjs", "2526", MAILS], { stdio: "ignore" });
const app = spawn("bun", ["run", "dev", "--port", "5182", "--strictPort"], {
  stdio: "ignore", shell: process.platform === "win32",
  env: { ...process.env, GMAIL_USER: "coach.teste@gmail.com", GMAIL_APP_PASSWORD: "senha-de-teste", SMTP_HOST: "127.0.0.1", SMTP_PORT: "2526" },
});
for (let i = 0; i < 90 && !(await up()); i++) await new Promise((r) => setTimeout(r, 1000));

const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const p = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: "pt-BR" })).newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
const finish = (code) => { kill(app); kill(sink); process.exit(code); };
const step = async (name, fn) => {
  try { await fn(); console.log("ok   " + name); }
  catch (e) { console.log("FAIL " + name + ": " + e.message.split("\n")[0]); await p.screenshot({ path: `${out}/email-fail.png` }); await b.close(); finish(1); }
};
const newStudent = async (name, email) => {
  await p.getByRole("button", { name: "Novo aluno" }).click();
  await p.getByLabel("Nome").fill(name);
  await p.getByLabel("E-mail").fill(email);
  await p.getByRole("button", { name: "Salvar" }).click();
  await p.getByRole("dialog").getByText(`Convidar ${name.split(" ")[0]}`).waitFor();
};

await step("app abre o painel", async () => { await p.goto(BASE + "/admin", { waitUntil: "networkidle" }); await p.getByRole("button", { name: "Novo aluno" }).waitFor(); });
await step("'Enviar por e-mail' manda o convite direto para o e-mail do aluno", async () => {
  await newStudent("Carla Dias", "carla@exemplo.com");
  await p.getByRole("dialog").getByText("O app envia o convite direto para o e-mail do aluno.").waitFor();
  await p.getByRole("dialog").getByRole("button", { name: "Enviar por e-mail" }).click();
  await p.getByText("Convite enviado para carla@exemplo.com").waitFor({ timeout: 20000 });
  await p.getByRole("listitem", { name: "Carla Dias" }).getByText(/Convite enviado/).waitFor();
  const mails = JSON.parse(readFileSync(MAILS, "utf8"));
  const m = mails.at(-1);
  if (!m || !m.to.includes("carla@exemplo.com")) throw new Error("e-mail não recebido: " + JSON.stringify(mails.map((x) => x.to)));
  if (!/coach\.teste@gmail\.com/.test(m.from)) throw new Error("remetente " + m.from);
  const raw = m.data.replace(/=\r?\n/g, "").replace(/=3D/g, "=");
  if (!/Subject: .*Coach Osmar/i.test(m.data) && !/Subject: =\?UTF-8\?/i.test(m.data)) throw new Error("assunto ausente");
  if (!raw.includes("/convite?nome=Carla")) throw new Error("link de cadastro ausente no e-mail");
  if (!raw.includes("Fazer meu cadastro")) throw new Error("botão ausente no e-mail");
  await p.screenshot({ path: `${out}/email-enviado.png` });
});
await step("se o envio falha, avisa e NÃO marca como enviado", async () => {
  kill(sink); sink = null;
  await new Promise((r) => setTimeout(r, 500));
  await newStudent("Davi Rocha", "davi@exemplo.com");
  await p.getByRole("dialog").getByRole("button", { name: "Enviar por e-mail" }).click();
  await p.getByText("O e-mail não foi enviado").waitFor({ timeout: 30000 });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  if (await p.getByRole("listitem", { name: "Davi Rocha" }).getByText(/Convite enviado/).count()) throw new Error("marcou enviado mesmo com falha");
});
console.log(errors.length ? "console errors:\n  " + errors.join("\n  ") : "no console errors");
await b.close();
finish(errors.length ? 1 : 0);
