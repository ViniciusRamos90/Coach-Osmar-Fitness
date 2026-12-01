// Envio do convite por e-mail — só roda no servidor (nunca vai para o navegador).
// Usa o Gmail do personal via SMTP com "senha de app". Configuração em .env.local (fora do git):
//   GMAIL_USER=seuemail@gmail.com
//   GMAIL_APP_PASSWORD=abcd efgh ijkl mnop
//   INVITE_FROM_NAME=Coach Osmar Bacchiega   (opcional)
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import nodemailer from "nodemailer";
import { inviteEmailHtml, inviteMessage } from "./local/invite";
import { isEmail } from "./local/models";

function readLocalEnv(): Record<string, string> {
  const file = resolve(process.cwd(), ".env.local");
  if (!existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
  return out;
}

function config() {
  const env = { ...readLocalEnv(), ...process.env };
  const user = env.GMAIL_USER?.trim();
  const pass = env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  // SMTP_HOST/SMTP_PORT só para testes automáticos (servidor de e-mail falso local); o normal é o Gmail.
  const host = env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(env.SMTP_PORT) || 465;
  return user && pass ? { user, pass, host, port, fromName: env.INVITE_FROM_NAME?.trim() || "Coach Osmar Bacchiega" } : null;
}

export const emailConfigured = () => config() !== null;

// Proteção simples enquanto não há login: no máximo 30 convites por hora neste servidor.
const sent: number[] = [];
const LIMIT = 30;

export class InviteEmailError extends Error {}

export async function sendInviteEmail(input: { origin: string; name: string; email: string }) {
  const cfg = config();
  if (!cfg) throw new InviteEmailError("O envio automático de e-mail ainda não foi configurado.");
  if (!isEmail(input.email)) throw new InviteEmailError("E-mail do aluno inválido.");
  if (!/^https?:\/\/[^/\s]+$/.test(input.origin.replace(/\/$/, ""))) throw new InviteEmailError("Endereço do app inválido.");
  const now = Date.now();
  while (sent.length && now - sent[0]! > 3600_000) sent.shift();
  if (sent.length >= LIMIT) throw new InviteEmailError("Muitos convites na última hora. Tente de novo mais tarde.");

  const student = { name: input.name.trim().slice(0, 80) || "aluno", email: input.email.trim() };
  const msg = inviteMessage(input.origin, student);
  const transport = nodemailer.createTransport(cfg.port === 465
    ? { host: cfg.host, port: cfg.port, secure: true, auth: { user: cfg.user, pass: cfg.pass } }
    : { host: cfg.host, port: cfg.port, secure: false, ignoreTLS: true, auth: { user: cfg.user, pass: cfg.pass } });
  try {
    await transport.sendMail({
      from: { name: cfg.fromName, address: cfg.user },
      to: student.email,
      subject: msg.subject,
      text: msg.body,
      html: inviteEmailHtml(input.origin, student),
    });
  } catch (e) {
    const code = (e as { code?: string; responseCode?: number }).code;
    if (code === "EAUTH") throw new InviteEmailError("O Gmail recusou o login. Confira o e-mail e a senha de app no .env.local.");
    throw new InviteEmailError("Não foi possível enviar agora. Verifique a internet e tente de novo.");
  }
  sent.push(now);
}
