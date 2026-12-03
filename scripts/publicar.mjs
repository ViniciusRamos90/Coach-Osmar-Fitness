// Publica na Cloudflare o que está no último commit, com o login ligado.
// Monta numa pasta separada e PARA se achar o nome ou o e-mail de quem publica dentro do pacote.
// Uso: node scripts/publicar.mjs <pasta de trabalho vazia> <caminho do wrangler.js>
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";

const [dir, wrangler] = process.argv.slice(2);
if (!dir || !wrangler) { console.error("Faltou a pasta ou o wrangler."); process.exit(1); }
mkdirSync(dir); // falha se já existir: nunca mistura com uma montagem antiga
const win = process.platform === "win32";
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { cwd: dir, encoding: "utf8", shell: win && cmd === "bun", env: { ...process.env, ...env } });
  if (r.status !== 0) { console.error(`Falhou: ${cmd} ${args[0]}\n${(r.stdout ?? "").slice(-1500)}${(r.stderr ?? "").slice(-1500)}`); process.exit(1); }
  return r.stdout + r.stderr;
};
writeFileSync(join(dir, "app.tar"), execFileSync("git", ["archive", "HEAD"], { maxBuffer: 2 ** 30 }));
run("tar", ["-xf", "app.tar"]);
run("bun", ["install", "--frozen-lockfile"]);
run("bun", ["run", "build"], { NITRO_PRESET: "cloudflare-module", VITE_LOGIN_PAINEL: "1" });
console.log("montagem ok");

const out = join(dir, ".output");
const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
for (const f of files(join(out, "server"))) if (/_tanstack-start-manifest/.test(f)) writeFileSync(f, readFileSync(f, "utf8").replace(/"[A-Z]:\/[^"]*\/src\//g, '"/app/src/'));
const cfg = join(out, "server", "wrangler.json");
writeFileSync(cfg, JSON.stringify({ ...JSON.parse(readFileSync(cfg, "utf8")), name: "coach-osmar" }));

const git = (k) => { try { return execFileSync("git", ["config", k], { encoding: "utf8" }).trim(); } catch { return ""; } };
const words = [userInfo().username, git("user.email").split("@")[0], git("user.name").split(" ")[0]].filter((w) => w.length > 3);
const plain = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const bad = files(out).filter((f) => /\.(m?js|json|html|css|txt)$/.test(f)).filter((f) => { const t = plain(readFileSync(f, "utf8")); return words.some((w) => t.includes(plain(w))); });
if (bad.length) { console.error("PAREI: dados pessoais em\n" + bad.join("\n")); process.exit(1); }
console.log("sem dados pessoais");

run(process.execPath, [wrangler, "deploy", "-c", cfg], { CI: "1", WRANGLER_SEND_METRICS: "false" });
console.log("publicado");
