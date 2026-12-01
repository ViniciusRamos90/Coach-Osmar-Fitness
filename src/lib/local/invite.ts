import type { Student } from "./models";

// Convite do aluno. Nesta fase (sem servidor) o app NÃO envia e-mail sozinho: abre o Gmail/e-mail/WhatsApp do
// personal com a mensagem pronta e ele aperta Enviar. Só marcamos "enviado" quando o personal confirma.
// o link abre /convite, que pré-preenche nome e e-mail e leva ao cadastro (questionário inicial).
// Na fase com servidor, o link passa a levar um código único que libera o cadastro só para esse e-mail.

export function inviteLink(origin: string, s: Pick<Student, "name" | "email">): string {
  const q = new URLSearchParams({ nome: s.name.trim(), email: (s.email ?? "").trim() });
  return `${origin.replace(/\/$/, "")}/convite?${q.toString()}`;
}

export function inviteMessage(origin: string, s: Pick<Student, "name" | "email">) {
  const first = s.name.trim().split(/\s+/)[0] || "";
  const link = inviteLink(origin, s);
  const subject = "Seu acesso ao app Coach Osmar";
  const body = [
    `Olá, ${first}!`,
    "",
    "Você foi autorizado a usar o app de treinos do Coach Osmar Bacchiega.",
    "Abra o link abaixo no seu celular para se cadastrar e receber o seu treino:",
    "",
    link,
    "",
    "Dica: depois de abrir, use \"Adicionar à tela inicial\" no navegador para ter o app no celular.",
  ].join("\n");
  return {
    link,
    subject,
    body,
    mailto: `mailto:${encodeURIComponent((s.email ?? "").trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(body)}`,
    /** Abre o Gmail no navegador com destinatário, assunto e texto prontos (funciona sem programa de e-mail instalado). */
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent((s.email ?? "").trim())}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
  };
}

/** Lê nome e e-mail do link de convite (?nome=…&email=…). */
export function readInvite(search: string): { name: string; email: string } | null {
  const q = new URLSearchParams(search);
  const name = (q.get("nome") ?? "").trim();
  const email = (q.get("email") ?? "").trim();
  return name || email ? { name, email } : null;
}

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Versão HTML do convite (enviada pelo servidor): logo, saudação e botão com o link. */
export function inviteEmailHtml(origin: string, s: Pick<Student, "name" | "email">): string {
  const first = esc(s.name.trim().split(/\s+/)[0] || "");
  const link = esc(inviteLink(origin, s));
  const base = esc(origin.replace(/\/$/, ""));
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f4f8;font-family:Arial,Helvetica,sans-serif;color:#16172b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;padding:28px">
<tr><td align="center"><img src="${base}/media/logo-sm.png" alt="Coach Osmar Bacchiega" width="200" style="display:block;width:200px;height:auto"></td></tr>
<tr><td style="padding-top:20px;font-size:22px;font-weight:bold">Olá, ${first}!</td></tr>
<tr><td style="padding-top:10px;font-size:15px;line-height:22px;color:#5d6173">Você foi autorizado a usar o app de treinos do <strong style="color:#16172b">Coach Osmar Bacchiega</strong>. Toque no botão abaixo no seu celular para fazer o cadastro e receber o seu treino.</td></tr>
<tr><td align="center" style="padding:24px 0"><a href="${link}" style="display:inline-block;background:#7d1919;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 28px;border-radius:12px">Fazer meu cadastro</a></td></tr>
<tr><td style="font-size:12px;line-height:18px;color:#5d6173">Se o botão não abrir, copie este endereço no navegador:<br><a href="${link}" style="color:#131258;word-break:break-all">${link}</a></td></tr>
<tr><td style="padding-top:16px;font-size:12px;color:#5d6173">Dica: depois de abrir, use "Adicionar à tela inicial" no navegador para ter o app no celular.</td></tr>
</table></td></tr></table></body></html>`;
}
