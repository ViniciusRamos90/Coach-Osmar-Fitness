// Validação completa: tipos + testes de lógica + testes no navegador (todas as telas e fluxos).
// Uso: bun run validar            (sobe um servidor temporário se nenhum estiver rodando)
//      BASE=http://localhost:5173 bun run validar   (usa um servidor já aberto)
//      bun run validar:matriz   (tudo de novo no Safari/WebKit e Firefox + telas em 5 aparelhos)
// Cada ajuste aprovado pelo usuário está listado em docs/ajustes-validados.md com o teste que o protege.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const OUT = "e2e-out";
mkdirSync(OUT, { recursive: true });
const results = [];
const run = (name, cmd, args, env = {}) => {
  process.stdout.write(`\n▶ ${name}\n`);
  // limite por etapa: um navegador de teste travado não segura a validação por horas (conta como falha)
  const r = spawnSync(cmd, args, { stdio: "pipe", encoding: "utf8", env: { ...process.env, MSYS_NO_PATHCONV: "1", ...env }, shell: false, timeout: 20 * 60_000, killSignal: "SIGKILL" });
  const out = (r.stdout ?? "") + (r.stderr ?? "") + (r.error?.code === "ETIMEDOUT" ? "\nFAIL etapa passou de 20 min (travou)\n" : "");
  const failed = r.status !== 0 || /^FAIL /m.test(out) || /console errors:/.test(out) || /[1-9]\d* route\(s\) with problems/.test(out);
  process.stdout.write(out.split("\n").filter((l) => /^(ok|FAIL)|Tests |error|problems|console errors|✗|×/.test(l)).join("\n") + "\n");
  results.push({ name, ok: !failed });
  return !failed;
};

const up = async (base) => { try { return (await fetch(base + "/hoje")).ok; } catch { return false; } };
let base = process.env.BASE;
let server = null;
if (!base) {
  for (const b of ["http://localhost:5173", "http://localhost:8080"]) if (await up(b)) { base = b; break; }
}
if (!base) {
  base = "http://localhost:5199";
  process.stdout.write(`Subindo servidor temporário em ${base}…\n`);
  server = spawn("bun", ["run", "dev", "--port", "5199", "--strictPort"], { stdio: "ignore", shell: process.platform === "win32" });
  for (let i = 0; i < 60 && !(await up(base)); i++) await new Promise((r) => setTimeout(r, 1000));
}

try {
  run("Tipos (TypeScript)", process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit"]);
  run("Testes de lógica", "bun", ["run", "test"]);
  run("Regras de acesso do banco (quem vê o quê)", process.execPath, ["scripts/banco/regras.mjs"]);
  run("Telas no celular (erros e conteúdo saindo da tela)", process.execPath, ["scripts/e2e/shot.mjs", base, OUT]);
  run("Fluxo do aluno (treino completo)", process.execPath, ["scripts/e2e/flow.mjs", base, OUT]);
  run("Exercícios (mapa, grade, filtros, favoritos)", process.execPath, ["scripts/e2e/exercicios.mjs", base, OUT]);
  run("Corpo (peso, meta, IMC)", process.execPath, ["scripts/e2e/corpo.mjs", base, OUT]);
  run("Painel do personal + convite", process.execPath, ["scripts/e2e/admin.mjs", base, OUT]);
  run("Login do personal", process.execPath, ["scripts/e2e/login.mjs", base, OUT]);
  run("App instalável + avisos dos links de convite", process.execPath, ["scripts/e2e/instalar.mjs", base, OUT]);
  run("Cenários avançados (offline, recarregar, toque duplo, histórico, relógio, teclado, acessibilidade…)", process.execPath, ["scripts/e2e/cenarios.mjs", base, OUT]);
  if (process.argv.includes("--matriz")) {
    for (const engine of ["webkit", "firefox"]) {
      const env = { ENGINE: engine };
      run(`[${engine}] Fluxo do aluno`, process.execPath, ["scripts/e2e/flow.mjs", base, OUT], env);
      run(`[${engine}] Exercícios`, process.execPath, ["scripts/e2e/exercicios.mjs", base, OUT], env);
      run(`[${engine}] Corpo`, process.execPath, ["scripts/e2e/corpo.mjs", base, OUT], env);
      run(`[${engine}] Painel + convite`, process.execPath, ["scripts/e2e/admin.mjs", base, OUT], env);
      run(`[${engine}] Login do personal`, process.execPath, ["scripts/e2e/login.mjs", base, OUT], env);
      run(`[${engine}] App instalável + convites`, process.execPath, ["scripts/e2e/instalar.mjs", base, OUT], env);
      run(`[${engine}] Cenários avançados`, process.execPath, ["scripts/e2e/cenarios.mjs", base, OUT], env);
    }
    for (const [engine, device] of [["webkit", "iPhone SE"], ["webkit", "iPhone 15"], ["chrome", "Pixel 7"], ["webkit", "iPad Mini"], ["firefox", "desktop"]]) {
      run(`[${engine} · ${device}] Todas as telas`, process.execPath, ["scripts/e2e/shot.mjs", base, `${OUT}/matriz-${engine}-${device.replace(/\s/g, "_")}`], { ENGINE: engine, DEVICE: device });
    }
    run("[webkit · iPhone SE] Cenários avançados", process.execPath, ["scripts/e2e/cenarios.mjs", base, OUT], { ENGINE: "webkit", DEVICE: "iPhone SE" });
  }
} finally {
  if (server) {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else server.kill();
  }
}

process.stdout.write("\n==== Resultado ====\n" + results.map((r) => `${r.ok ? "OK   " : "FALHOU"} ${r.name}`).join("\n") + "\n");
process.exit(results.every((r) => r.ok) ? 0 : 1);
