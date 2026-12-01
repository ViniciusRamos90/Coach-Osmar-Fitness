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
