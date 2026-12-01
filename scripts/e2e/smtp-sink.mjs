// Servidor de e-mail falso (só para testes): aceita qualquer login e grava cada e-mail recebido em JSON.
// Uso: node scripts/e2e/smtp-sink.mjs <porta> <arquivo.json>
import { createServer } from "node:net";
import { writeFileSync } from "node:fs";
const [port = "2525", file = "e2e-out/emails.json"] = process.argv.slice(2);
const mails = [];
writeFileSync(file, "[]");
createServer((sock) => {
  let mode = "cmd", buf = "", cur = { to: [] }, data = "";
  const say = (l) => sock.write(l + "\r\n");
  say("220 sink ESMTP");
  sock.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let i;
    while ((i = buf.indexOf("\r\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (mode === "data") {
        if (line === ".") { mails.push({ ...cur, data }); writeFileSync(file, JSON.stringify(mails, null, 2)); cur = { to: [] }; data = ""; mode = "cmd"; say("250 OK queued"); }
        else data += (line.startsWith("..") ? line.slice(1) : line) + "\n";
        continue;
      }
      if (mode === "authuser") { mode = "authpass"; say("334 UGFzc3dvcmQ6"); continue; }
      if (mode === "authpass") { mode = "cmd"; say("235 Authenticated"); continue; }
      const cmd = line.toUpperCase();
      if (cmd.startsWith("EHLO")) { sock.write("250-sink\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n"); }
      else if (cmd.startsWith("HELO")) say("250 sink");
      else if (cmd.startsWith("AUTH PLAIN")) say("235 Authenticated");
      else if (cmd.startsWith("AUTH LOGIN")) { mode = "authuser"; say("334 VXNlcm5hbWU6"); }
      else if (cmd.startsWith("MAIL FROM")) { cur.from = line.slice(10).trim(); say("250 OK"); }
      else if (cmd.startsWith("RCPT TO")) { cur.to.push(line.slice(8).trim().replace(/[<>]/g, "")); say("250 OK"); }
      else if (cmd === "DATA") { mode = "data"; say("354 End with <CR><LF>.<CR><LF>"); }
      else if (cmd === "QUIT") { say("221 Bye"); sock.end(); }
      else say("250 OK");
    }
  });
  sock.on("error", () => {});
}).listen(Number(port), "127.0.0.1", () => console.log(`smtp sink on ${port}`));
