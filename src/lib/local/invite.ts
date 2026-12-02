import type { Student } from "./models";

// Convite do aluno: só por link. O personal compartilha ou copia e envia como preferir.
// O link abre /convite, que pré-preenche nome e e-mail e leva ao cadastro (questionário inicial).
// Na fase com servidor, o link passa a levar um código de uso único.

export function inviteLink(origin: string, s: Pick<Student, "name" | "email">): string {
  const q = new URLSearchParams({ nome: s.name.trim(), email: (s.email ?? "").trim() });
  return `${origin.replace(/\/$/, "")}/convite?${q.toString()}`;
}

export function inviteMessage(origin: string, s: Pick<Student, "name" | "email">, opts: { link?: string | undefined; marca?: string | undefined } = {}) {
  const first = s.name.trim().split(/\s+/)[0] || "";
  const link = opts.link ?? inviteLink(origin, s);
  const body = [
    `Olá, ${first}!`,
    "",
    opts.marca ? `${opts.marca} convidou você para o app de treinos.` : "Você foi autorizado a usar o app de treinos do Coach Osmar Bacchiega.",
    "Abra o link abaixo no seu celular para se cadastrar e receber o seu treino:",
    "",
    link,
    "",
    "Dica: depois de abrir, use \"Adicionar à tela inicial\" no navegador para ter o app no celular.",
  ].join("\n");
  return { link, body };
}

/** Lê nome e e-mail do link de convite (?nome=…&email=…). */
export function readInvite(search: string): { name: string; email: string } | null {
  const q = new URLSearchParams(search);
  const name = (q.get("nome") ?? "").trim();
  const email = (q.get("email") ?? "").trim();
  return name || email ? { name, email } : null;
}
