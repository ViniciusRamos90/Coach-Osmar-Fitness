import { liveQuery } from "dexie";
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { readLocal, replaceLocal } from "./db";
import { localDB } from "./local/db";
import { LOCAL_STUDENT_ID } from "./local/models";
import { fingerprint, isUuid, measureIn, measureOut, pending, routineIn, routineOut, sessionIn, sessionOut, studentIn, studentOut, workoutIn, workoutOut } from "./sync-map";

// O aparelho continua sendo a fonte das telas (funciona sem internet). Este arquivo compara o que está aqui com o que já foi
// enviado, envia a diferença e traz o que mudou no servidor. Mudança ainda não enviada nunca é sobrescrita pelo servidor.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type Kind = "personal" | "aluno";
type Table = "alunos" | "planos" | "treinos" | "atividades" | "medidas" | "favoritos";
type Result = { data: unknown; error: { message: string; code?: string } | null };
const db = supabase as unknown as { rpc(fn: string, args?: object): PromiseLike<Result>; from(t: string): { delete(): { eq(c: string, v: unknown): PromiseLike<Result> } } };

const OWNER = "coach-osmar:dados-de";
const SYNCED = "coach-osmar:enviados";
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export type SyncStatus = "off" | "ok" | "sending" | "offline" | "problem";
let status: SyncStatus = "off";
const watchers = new Set<() => void>();
const setStatus = (s: SyncStatus) => { if (s !== status) { status = s; watchers.forEach((w) => w()); } };
export const useSyncStatus = () => useSyncExternalStore((w) => { watchers.add(w); return () => void watchers.delete(w); }, () => status, () => "off" as const);
export const SYNC_LABEL: Record<SyncStatus, string> = {
  off: "Dados salvos neste aparelho.", ok: "Dados salvos na sua conta.", sending: "Salvando na sua conta…",
  offline: "Sem conexão: salvo neste aparelho e enviado depois.", problem: "Parte dos dados ainda não foi enviada. Continua salva neste aparelho.",
};

const readSynced = (): Map<string, string> => { try { return new Map(JSON.parse(get(SYNCED) ?? "[]") as [string, string][]); } catch { return new Map(); } };
const writeSynced = (m: Map<string, string>) => localStorage.setItem(SYNCED, JSON.stringify([...m]));

/** Tudo o que este tipo de conta envia: chave "tabela:id" → conteúdo. */
async function snapshot(kind: Kind): Promise<Map<string, Row>> {
  const out = new Map<string, Row>();
  const put = (t: Table, list: Row[]) => { for (const r of list) if (t === "favoritos" || isUuid(r.id as string)) out.set(`${t}:${r.id as string}`, r); };
  const d = localDB();
  put("favoritos", (await d.exerciseOverrides.toArray()).filter((o) => o.isFavorite).map((o) => ({ id: o.id })));
  if (kind === "personal") {
    put("alunos", (await d.students.toArray()).filter((s) => s.id !== LOCAL_STUDENT_ID).map(studentOut));
    put("planos", (await d.routines.toArray()).map(routineOut));
  } else {
    const app = readLocal();
    put("treinos", (await d.sessions.toArray()).map(sessionOut));
    put("atividades", app.workouts.map(workoutOut));
    put("medidas", app.measurements.map(measureOut));
  }
  return out;
}
const prints = (snap: Map<string, Row>) => new Map([...snap].map(([k, r]) => [k, fingerprint(r)]));

const SAVE: Record<Exclude<Table, "favoritos">, string> = { alunos: "salvar_aluno", planos: "salvar_plano", treinos: "salvar_treino", atividades: "salvar_atividade", medidas: "salvar_medida" };
const SERVER: Record<Exclude<Table, "favoritos">, string> = { alunos: "alunos", planos: "planos", treinos: "treinos_feitos", atividades: "atividades", medidas: "medidas" };
const ORDER: Table[] = ["alunos", "planos", "treinos", "atividades", "medidas", "favoritos"];

class Offline extends Error {}
const isNetwork = (e: { message: string; code?: string }) => !e.code; // sem código do banco: não chegou lá (sem internet ou servidor fora)

async function push(kind: Kind): Promise<number> {
  const snap = await snapshot(kind);
  const local = prints(snap);
  const todo = pending(local, readSynced());
  let failed = 0;
  const call = async (p: PromiseLike<Result>, done: () => void) => {
    const { error } = await p;
    if (!error) return done();
    if (isNetwork(error)) throw new Offline();
    console.error("Não enviado:", error.message);
    failed++;
  };
  const mark = (k: string, f: string | null) => { const m = readSynced(); if (f === null) m.delete(k); else m.set(k, f); writeSynced(m); };
  const rank = (k: string) => ORDER.indexOf(k.split(":")[0] as Table) * 2 + (snap.get(k)?.situacao === "active" ? 1 : 0); // ativos por último
  for (const k of todo.save.sort((a, b) => rank(a) - rank(b))) {
    const t = k.split(":")[0] as Table;
    const row = snap.get(k)!;
    await call(t === "favoritos" ? db.rpc("favoritar", { exercicio: row.id, favorito: true }) : db.rpc(SAVE[t], { d: row }), () => mark(k, local.get(k)!));
  }
  for (const k of todo.del.sort((a, b) => rank(b) - rank(a))) {
    const [t, id] = [k.slice(0, k.indexOf(":")) as Table, k.slice(k.indexOf(":") + 1)];
    await call(t === "favoritos" ? db.rpc("favoritar", { exercicio: id, favorito: false }) : db.from(SERVER[t]).delete().eq("id", id), () => mark(k, null));
  }
  return failed;
}

async function pull(kind: Kind) {
  const { data, error } = await db.rpc(kind === "personal" ? "dados_do_personal" : "dados_do_aluno");
  if (error) { if (isNetwork(error)) throw new Offline(); throw new Error(error.message); }
  const s = data as Record<string, Row[]> | null;
  if (!s) return;
  const d = localDB();
  const synced = readSynced();
  const local = prints(await snapshot(kind));
  /** Só mexe no que não tem mudança local à espera de envio. */
  const free = (k: string) => local.get(k) === synced.get(k);
  const merge = <T extends { id: string }>(t: Table, rows: Row[], into: (r: Row) => T, out: (x: T) => Row) => {
    const server = rows.map(into);
    const ids = new Set(server.map((x) => x.id));
    const put = server.filter((x) => free(`${t}:${x.id}`));
    for (const x of put) synced.set(`${t}:${x.id}`, fingerprint(out(x)));
    const del = [...synced.keys()].filter((k) => k.startsWith(`${t}:`) && !ids.has(k.slice(t.length + 1)) && free(k));
    for (const k of del) synced.delete(k);
    return { put, del: del.map((k) => k.slice(t.length + 1)) };
  };
  if (kind === "personal") {
    const a = merge("alunos", s.alunos ?? [], studentIn, studentOut), p = merge("planos", s.planos ?? [], (r) => routineIn(r), routineOut);
    await d.transaction("rw", d.students, d.routines, async () => {
      await d.students.bulkPut(a.put); await d.students.bulkDelete(a.del);
      await d.routines.bulkPut(p.put); await d.routines.bulkDelete(p.del);
    });
  } else {
    const plans = (s.planos ?? []).map((r) => routineIn(r, true)); // o treino do aluno vem sempre do servidor
    const t = merge("treinos", s.treinos ?? [], sessionIn, sessionOut);
    const w = merge("atividades", s.atividades ?? [], workoutIn, workoutOut), m = merge("medidas", s.medidas ?? [], measureIn, measureOut);
    await d.transaction("rw", d.routines, d.sessions, async () => {
      const keep = new Set(plans.map((x) => x.id));
      await d.routines.bulkDelete((await d.routines.toCollection().primaryKeys()).filter((id) => !keep.has(id)));
      await d.routines.bulkPut(plans);
      await d.sessions.bulkPut(t.put); await d.sessions.bulkDelete(t.del);
    });
    replaceLocal(w, m);
  }
  const fav = new Set((s.favoritos ?? []) as unknown as string[]);
  await d.transaction("rw", d.exerciseOverrides, async () => {
    for (const id of fav) if (free(`favoritos:${id}`)) { await d.exerciseOverrides.put({ ...(await d.exerciseOverrides.get(id)), id, isFavorite: true }); synced.set(`favoritos:${id}`, fingerprint({ id })); }
    for (const k of [...synced.keys()].filter((x) => x.startsWith("favoritos:") && !fav.has(x.slice(10)) && free(x))) {
      const id = k.slice(10);
      await d.exerciseOverrides.put({ ...(await d.exerciseOverrides.get(id)), id, isFavorite: false });
      synced.delete(k);
    }
  });
  writeSynced(synced);
}

let kindNow: Kind | null = null;
let running: Promise<boolean> | null = null;
let again = false;
let lastPull = 0;

/** Envia e traz. Uma vez por vez; true = tudo enviado. */
async function cycle(withPull: boolean): Promise<boolean> {
  if (!kindNow) return false;
  if (running) { again = true; return running; }
  const kind = kindNow;
  running = (async () => {
    setStatus("sending");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session || get(OWNER) !== session.user.id) { setStatus("offline"); return false; }
      const failed = await push(kind);
      if (withPull || Date.now() - lastPull > 60_000) { await pull(kind); lastPull = Date.now(); }
      setStatus(failed ? "problem" : "ok");
      return !failed;
    } catch (e) {
      setStatus(e instanceof Offline ? "offline" : "problem");
      return false;
    }
  })();
  const ok = await running;
  running = null;
  if (again) { again = false; schedule(); }
  return ok;
}

let timer: ReturnType<typeof setTimeout> | undefined;
const schedule = (ms = 1200) => { clearTimeout(timer); timer = setTimeout(() => void cycle(false), ms); };

/** Liga a sincronização para a conta logada. Conta diferente da anterior: limpa os dados da outra antes. */
export async function startSync(userId: string, kind: Kind) {
  const owner = get(OWNER);
  if (owner && owner !== userId) await wipeLocal();
  localStorage.setItem(OWNER, userId);
  if (kindNow === kind) { void cycle(true); return; }
  kindNow = kind;
  let first = true;
  liveQuery(async () => { const d = localDB(); return Promise.all([d.routines.toArray(), d.students.toArray(), d.sessions.toArray(), d.exerciseOverrides.toArray()]); })
    .subscribe({ next: () => { if (first) first = false; else schedule(); }, error: () => {} });
  window.addEventListener("coach-osmar:dados", () => schedule());
  window.addEventListener("online", () => void cycle(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void cycle(Date.now() - lastPull > 15_000); });
  setInterval(() => { if (document.visibilityState === "visible") void cycle(false); }, 30_000);
  await cycle(true);
}

/** Tenta enviar o que falta antes de sair. true = nada ficou para trás. */
export async function flushAll(): Promise<boolean> {
  const kind = kindNow ?? (get("coach-osmar:conta") as Kind | null);
  if (!kind || !get(OWNER)) return true;
  const left = async () => { const t = pending(prints(await snapshot(kind)), readSynced()); return t.save.length + t.del.length; };
  if (!(await left())) return true;
  kindNow ??= kind;
  await running;
  await cycle(false);
  return !(await left());
}

/** Apaga deste aparelho os dados da conta (eles continuam no servidor). */
export async function wipeLocal() {
  const d = localDB();
  await d.transaction("rw", d.routines, d.students, d.sessions, d.exerciseOverrides, async () => {
    await Promise.all([d.routines.clear(), d.students.clear(), d.sessions.clear(), d.exerciseOverrides.clear()]);
  });
  for (const k of Object.keys(localStorage)) if (k.startsWith("coach-osmar:") && k !== "coach-osmar:login-painel" && k !== "coach-osmar:conta" && k !== "coach-osmar:marca") localStorage.removeItem(k);
  window.dispatchEvent(new Event("coach-osmar:dados-novos"));
}
