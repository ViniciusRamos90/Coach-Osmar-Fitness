// Versão otimizada para o link online (carrega rápido no celular, ao contrário do modo de desenvolvimento).
// Uso: bun run online            → gera o build e serve em http://localhost:5173 (onde o túnel aponta)
//      PORT=5174 bun run online  → outra porta
import { spawn, spawnSync } from "node:child_process";

const port = process.env.PORT ?? "5173";
console.log("Gerando a versão otimizada…");
const build = spawnSync("bun", ["run", "build"], { stdio: "inherit", env: { ...process.env, NITRO_PRESET: "node-server" }, shell: process.platform === "win32" });
if (build.status !== 0) { console.error("Build falhou."); process.exit(1); }
console.log(`Servindo em http://localhost:${port}`);
const server = spawn(process.execPath, [".output/server/index.mjs"], { stdio: "inherit", env: { ...process.env, PORT: port, NITRO_PORT: port } });
server.on("exit", (code) => process.exit(code ?? 0));
