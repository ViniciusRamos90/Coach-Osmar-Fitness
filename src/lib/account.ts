import { supabase } from "@/integrations/supabase/client";
import { isEmail, type WorkoutSession } from "@/lib/local/models";
import { measureIn, sessionIn } from "@/lib/sync-map";
import type { BodyMeasurement } from "@/lib/types";
import { setBrand, type Brand } from "@/lib/brand";
import { flushAll, startSync, wipeLocal } from "@/lib/sync";

// Contas (dono, personal e aluno). Quem protege os dados são as regras de acesso do banco; as telas só organizam.
// Os tipos gerados do Supabase ainda são do banco antigo, por isso o acesso solto aqui (e só aqui).
type Result = { data: unknown; error: { message: string; code?: string } | null };
type Query = PromiseLike<Result> & { eq(c: string, v: unknown): Query; maybeSingle(): PromiseLike<Result> };
const db = supabase as unknown as {
  rpc(fn: string, args?: object): PromiseLike<Result>;
  from(t: string): { select(c: string): Query; insert(v: object): PromiseLike<Result>; update(v: object): Query; delete(): Query };
};

/** Login ligado? Ligar com VITE_LOGIN_PAINEL=1 no .env e publicar. A chave no aparelho (testes) só consegue LIGAR. */
export function loginRequired() {
  if (import.meta.env["VITE_LOGIN_PAINEL"] === "1") return true;
  try { return localStorage.getItem("coach-osmar:login-painel") === "1"; } catch { return false; }
}

// Marca no aparelho de que já houve login, para o app do aluno abrir sem internet na academia.
const ACCOUNT_KEY = "coach-osmar:conta";
export type Kind = "personal" | "aluno";
export function deviceAccount(): Kind | null {
  try { const v = localStorage.getItem(ACCOUNT_KEY); return v === "personal" || v === "aluno" ? v : null; } catch { return null; }
}

export class AccountError extends Error {}

/** Traduz os erros do login e do banco para uma frase que a pessoa entende. */
export function friendly(message: string): string {
  if (/invalid login/i.test(message)) return "E-mail ou senha incorretos.";
  if (/not confirmed/i.test(message)) return "Confirme seu e-mail antes de entrar.";
  if (/rate limit|too many/i.test(message)) return "Muitas tentativas. Espere alguns minutos.";
  if (/weak|password should/i.test(message)) return "Senha fraca. Use outra, com 8 caracteres ou mais.";
  // mensagens escritas por nós no banco, em português
  if (/^(Convite|Este|Esta|Só o|Link|Use de|Informe|Confirme|Não dá|Você|Personal não)/.test(message)) return message;
  return "Não foi possível concluir. Confira sua internet e tente de novo.";
}
const fail = (message: string): never => { throw new AccountError(friendly(message)); };

export async function rpc<T>(fn: string, args: object = {}): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) fail(error.message);
  return data as T;
}

/** Código secreto do link: vem depois do #, então não vai para o servidor nem fica em registros de acesso. */
/** O link veio com algo depois do #, mas cortado ou alterado (ex.: quebrou a linha no WhatsApp). */
export const brokenLink = () => typeof window !== "undefined" && window.location.hash.length > 1 && !codeFromHash();

export const codeFromHash = () => (typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, "").match(/^[0-9a-f]{64}$/)?.[0] ?? "");

export function checkCredentials(email: string, password: string, again?: string): string | null {
  if (!isEmail(email)) return "Informe um e-mail válido.";
  if (again === undefined) return password ? null : "Informe sua senha.";
  return checkNewPassword(password, again);
}
export function checkNewPassword(password: string, again: string): string | null {
  if (password.length < 8) return "Use pelo menos 8 caracteres.";
  return password === again ? null : "As senhas não são iguais.";
}

/** Antes de trocar de conta: garante que nada da conta anterior fique sem enviar. */
async function leaveCurrent() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session && !(await flushAll())) throw new AccountError("Há dados da outra conta ainda não enviados neste aparelho. Conecte à internet e tente de novo.");
}

export async function signIn(email: string, password: string) {
  await leaveCurrent();
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) fail(error.message);
}

/** Cria a conta; se o e-mail já tem conta, entra com a senha digitada (ex.: cadastro interrompido no meio). */
export async function signUpOrIn(email: string, password: string) {
  await leaveCurrent();
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
  if (data?.session) return;
  if (error && !/already registered|already exists/i.test(error.message)) fail(error.message);
  const again = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (!again.error) return;
  if (error) throw new AccountError("Este e-mail já tem conta. Use a senha dela.");
  fail(again.error.message);
}

/** Sai da conta e apaga os dados dela deste aparelho. Sem tudo enviado, pergunta antes; false = a pessoa desistiu. */
export async function signOut(): Promise<boolean> {
  const { data: { session } } = await supabase.auth.getSession();
  if (session && !(await flushAll()) && !window.confirm("Há dados que ainda não foram enviados. Se sair agora, eles serão perdidos. Sair mesmo assim?")) return false;
  if (session) await wipeLocal();
  try { await supabase.auth.signOut({ scope: "local" }); } finally {
    try { localStorage.removeItem(ACCOUNT_KEY); } catch { /* sem armazenamento */ }
    setBrand(null);
  }
  return true;
}

export interface Me { id: string; personal: { nome: string; marca: string | null; logo: string | null } | null; blocked: boolean; dono: boolean; aluno: { id: string; nome: string; email: string | null; questionario: unknown } | null }

/** Quem está logado. null = ninguém. Também guarda no aparelho a marca a mostrar. */
export async function loadMe(): Promise<Me | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const id = session.user.id;
  const [p, d, a] = await Promise.all([
    db.from("personais").select("nome,marca,logo,bloqueado_em").eq("user_id", id).maybeSingle(),
    db.from("donos").select("user_id").eq("user_id", id).maybeSingle(),
    db.from("alunos").select("id,nome,email,questionario").eq("user_id", id).maybeSingle(),
  ]);
  const bad = p.error ?? d.error ?? a.error;
  if (bad) fail(bad.message);
  const row = p.data as { nome: string; marca: string | null; logo: string | null; bloqueado_em: string | null } | null;
  const blocked = !!row?.bloqueado_em;
  const me: Me = { id, personal: row && !blocked ? { nome: row.nome, marca: row.marca, logo: row.logo } : null, blocked, dono: !!d.data, aluno: a.data as Me["aluno"] };
  const kind: Kind | null = me.personal ? "personal" : me.aluno ? "aluno" : null;
  try { if (kind) localStorage.setItem(ACCOUNT_KEY, kind); else localStorage.removeItem(ACCOUNT_KEY); } catch { /* sem armazenamento */ }
  if (me.personal) setBrand({ marca: me.personal.marca || me.personal.nome, logo: me.personal.logo });
  if (kind) void startSync(id, kind).catch(() => {});
  if (!me.personal && me.aluno) setBrand((await rpc<Brand[]>("minha_marca"))[0] ?? null);
  return me;
}

export async function saveBrand(id: string, v: { nome: string; marca: string | null; logo: string | null }) {
  const { error } = await db.from("personais").update(v).eq("user_id", id);
  if (error) fail(error.message);
  setBrand({ marca: v.marca || v.nome, logo: v.logo });
}

/** Situação do aluno no servidor; cria o cadastro lá se ainda não existir. true = já fez o cadastro. */
export async function ensureStudent(s: { id: string; name: string }): Promise<boolean> {
  const { data, error } = await db.from("alunos").select("user_id").eq("id", s.id).maybeSingle();
  if (error) fail(error.message);
  if (data) return !!(data as { user_id: string | null }).user_id;
  const ins = await db.from("alunos").insert({ id: s.id, nome: s.name });
  if (ins.error && ins.error.code !== "23505") fail(ins.error.message); // já enviado pela sincronização
  return false;
}

export interface StudentProgress { sessions: WorkoutSession[]; measurements: BodyMeasurement[] }
/** O que o aluno registrou. As regras do banco só entregam ao personal dele. */
export async function loadStudentProgress(id: string): Promise<StudentProgress> {
  const [t, m] = await Promise.all([
    db.from("treinos_feitos").select("*,series_feitas(*)").eq("aluno_id", id),
    db.from("medidas").select("*").eq("aluno_id", id),
  ]);
  const bad = t.error ?? m.error;
  if (bad) fail(bad.message);
  return {
    sessions: (t.data as Record<string, unknown>[]).map((r) => sessionIn({ ...r, series: r["series_feitas"] })),
    measurements: (m.data as Record<string, unknown>[]).map(measureIn),
  };
}

/** Apaga o aluno e o histórico dele no servidor. */
export async function deleteStudent(id: string) {
  const { error } = await db.from("alunos").delete().eq("id", id);
  if (error) fail(error.message);
}

/** Link de convite do aluno. Reaproveita o já gerado neste aparelho: gerar outro cancela o que já foi enviado. */
export async function studentInviteLink(id: string, fresh = false): Promise<string> {
  const key = `coach-osmar:convite:${id}`;
  if (!fresh) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { link: string; until: number } | null;
      if (saved && saved.until > Date.now()) return saved.link;
    } catch { /* gera outro */ }
  }
  const link = `${window.location.origin}/convite#${await rpc<string>("criar_convite", { aluno: id })}`;
  try { localStorage.setItem(key, JSON.stringify({ link, until: Date.now() + 6 * 864e5 })); } catch { /* sem armazenamento */ }
  return link;
}

/** Envia as respostas do cadastro uma vez; sem internet, tenta de novo na próxima abertura do app. */
export async function sendQuestionnaire(answers: object) {
  const key = "coach-osmar:questionario-enviado";
  if (!loginRequired() || deviceAccount() !== "aluno") return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session || localStorage.getItem(key) === session.user.id) return;
    const { error } = await db.rpc("salvar_questionario", { respostas: answers });
    if (!error || /já respondido/.test(error.message)) localStorage.setItem(key, session.user.id);
  } catch { /* tenta na próxima */ }
}
