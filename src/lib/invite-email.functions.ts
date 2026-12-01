import { createServerFn } from "@tanstack/react-start";

// Ponte navegador → servidor para o convite por e-mail (a senha do Gmail fica só no servidor).

export const inviteEmailStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { emailConfigured } = await import("./invite-email.server");
  return { configured: emailConfigured() };
});

type Input = { origin: string; name: string; email: string };

export const sendInvite = createServerFn({ method: "POST" })
  .inputValidator((input: Input) => {
    if (!input || typeof input.email !== "string" || typeof input.name !== "string" || typeof input.origin !== "string") throw new Error("Dados do convite inválidos.");
    return { origin: input.origin, name: input.name, email: input.email };
  })
  .handler(async ({ data }): Promise<{ ok: boolean; error: string | null }> => {
    const { sendInviteEmail, InviteEmailError } = await import("./invite-email.server");
    try {
      await sendInviteEmail(data);
      return { ok: true, error: null };
    } catch (e) {
      return { ok: false, error: e instanceof InviteEmailError ? e.message : "Não foi possível enviar agora." };
    }
  });
