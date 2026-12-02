// Testa as regras de acesso do banco num Postgres de mentira (PGlite), sem tocar no Supabase.
// Uso: node scripts/banco/regras.mjs
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";

const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated;`);
for (const f of fs.readdirSync("supabase/migrations").sort()) await db.exec(fs.readFileSync(`supabase/migrations/${f}`, "utf8"));

const [C, A, B, X, N] = [1, 2, 3, 4, 5].map((n) => `00000000-0000-0000-0000-00000000000${n}`); // personal, Ana, Bia, estranho, e-mail não confirmado
await db.exec(`insert into auth.users values('${C}','c@x.com',now()),('${A}','ana@x.com',now()),('${B}','bia@x.com',now()),('${X}','x@x.com',now()),('${N}','nao@x.com',null); insert into public.personais values('${C}')`);

let ok = 0, bad = 0;
const chk = (name, cond) => { if (cond) ok++; else { bad++; console.log("FAIL " + name); } };
async function as(uid, sql) {
  await db.exec("begin");
  try {
    await db.exec(`select set_config('t.uid','${uid ?? ""}',true); set local role ${uid ? "authenticated" : "anon"}`);
    const r = await db.query(sql);
    await db.exec("commit");
    return r.rows.length ? r.rows : r.affectedRows || 0;
  } catch (e) { await db.exec("rollback"); return "ERRO " + e.message; }
}
const n = (r) => (Array.isArray(r) ? r.length : r);
const err = (r) => typeof r === "string";
const denied = (r) => err(r) && /permission denied|row-level security/.test(r);
const none = (r) => denied(r) || r === 0;
const one = (r) => { if (!Array.isArray(r)) throw new Error("preparação falhou: " + r); return r[0]; };

const newStudent = async (nome, email) => one(await as(C, `insert into alunos(nome,email) values('${nome}','${email}') returning id`));
const a = await newStudent("Ana", "ana@x.com"), b = await newStudent("Bia", "bia@x.com"), x = await newStudent("Nao", "nao@x.com");

// convites
const code = async (i) => one(await as(C, `select criar_convite('${i}') c`)).c;
const old = await code(a.id), ca = await code(a.id), cb = await code(b.id), cx = await code(x.id);
chk("convite antigo deixa de valer", none(await as(null, `select * from ver_convite('${old}')`)));
chk("boas-vindas com código válido", n(await as(null, `select * from ver_convite('${ca}')`)) === 1);
chk("código inventado não mostra nada", none(await as(null, `select * from ver_convite('x')`)));
chk("aluno não convida", /Só o personal/.test(await as(A, `select criar_convite('${a.id}')`)));
chk("sem conta não convida", denied(await as(null, `select criar_convite('${a.id}')`)));
chk("outro e-mail não aceita", /outro e-mail/.test(await as(B, `select aceitar_convite('${ca}')`)));
chk("e-mail não confirmado não aceita", /Confirme/.test(await as(N, `select aceitar_convite('${cx}')`)));
chk("Ana aceita", n(await as(A, `select aceitar_convite('${ca}')`)) === 1);
chk("convite não vale duas vezes", /inválido/.test(await as(A, `select aceitar_convite('${ca}')`)));
chk("Bia aceita", n(await as(B, `select aceitar_convite('${cb}')`)) === 1);
await db.exec(`update convites set expira_em = now() - interval '1 day' where aluno_id = '${x.id}'; update auth.users set email_confirmed_at = now() where id = '${N}'`);
chk("convite vencido não vale", /vencido/.test(await as(N, `select aceitar_convite('${cx}')`)));
chk("questionário salva", !err(await as(A, `select salvar_questionario('{"heightCm":170,"weightKg":70}')`)));
chk("questionário uma vez só", /já respondido/.test(await as(A, `select salvar_questionario('{}')`)));

// treinos do personal
const p = one(await as(C, `insert into planos(aluno_id,nome,situacao) values('${a.id}','P','active') returning id`));
const d = one(await as(C, `insert into planos(aluno_id,nome) values('${a.id}','Rascunho') returning id`));
const ses = [];
for (const q of [p, d]) {
  const s = one(await as(C, `insert into sessoes_plano(plano_id,nome,dias_semana) values('${q.id}','A','{0,3}') returning id`));
  ses.push(s);
  one(await as(C, `insert into exercicios_plano(sessao_id,exercicio_id) values('${s.id}','lib-0001') returning id`));
}
for (const t of ["planos", "sessoes_plano", "exercicios_plano"]) {
  chk(`Ana vê só o ativo: ${t}`, n(await as(A, `select * from ${t}`)) === 1);
  chk(`Bia não vê: ${t}`, none(await as(B, `select * from ${t}`)));
  chk(`personal vê tudo: ${t}`, n(await as(C, `select * from ${t}`)) === 2);
  chk(`Ana não apaga: ${t}`, none(await as(A, `delete from ${t} returning 1`)));
}
chk("Ana não põe exercício no treino", denied(await as(A, `insert into exercicios_plano(sessao_id,exercicio_id) values('${ses[0].id}','lib-9')`)));
chk("um treino ativo por aluno", err(await as(C, `insert into planos(aluno_id,nome,situacao) values('${a.id}','Q','active')`)));

// registros do aluno
const t1 = one(await as(A, `insert into treinos_feitos(aluno_id,nome,situacao,inicio) values('${a.id}','T','completed',now()) returning id`));
one(await as(A, `insert into series_feitas(treino_id,exercicio_id,numero,repeticoes,carga,situacao) values('${t1.id}','l',1,10,20,'done') returning id`));
one(await as(A, `insert into medidas(aluno_id,data,peso_kg) values('${a.id}',now(),70) returning id`));
one(await as(A, `insert into atividades(aluno_id,nome,data,situacao) values('${a.id}','Corrida',now(),'concluido') returning id`));
one(await as(A, `insert into favoritos values('${A}','l') returning 1`));
one(await as(C, `insert into notas_alunos values('${a.id}','segredo') returning 1`));
one(await as(C, `insert into ajustes_exercicios values('l','{}') returning 1`));
for (const t of ["treinos_feitos", "series_feitas", "medidas", "atividades"]) {
  chk(`Ana vê o dela: ${t}`, n(await as(A, `select * from ${t}`)) === 1);
  chk(`Bia não vê: ${t}`, none(await as(B, `select * from ${t}`)));
  chk(`Bia não altera: ${t}`, none(await as(B, `update ${t} set atualizado_em = now() returning 1`)));
  chk(`Bia não apaga: ${t}`, none(await as(B, `delete from ${t} returning 1`)));
  chk(`personal consulta: ${t}`, n(await as(C, `select * from ${t}`)) === 1);
  chk(`personal não apaga: ${t}`, none(await as(C, `delete from ${t} returning 1`)));
}
chk("Bia não grava em nome da Ana", denied(await as(B, `insert into medidas(aluno_id,data) values('${a.id}',now())`)));
chk("Bia não grava série no treino da Ana", denied(await as(B, `insert into series_feitas(treino_id,exercicio_id,numero,repeticoes,carga,situacao) values('${t1.id}','l',2,1,1,'done')`)));
chk("Ana não passa registro para a Bia", denied(await as(A, `update medidas set aluno_id = '${b.id}'`)));
for (const q of ["notas_alunos", "convites", "ajustes_exercicios"]) chk(`Ana não vê ${q}`, none(await as(A, `select * from ${q}`)));
chk("favoritos são de cada um", none(await as(B, "select * from favoritos")));
chk("Ana vê só o próprio cadastro", n(await as(A, "select * from alunos")) === 1);
chk("Ana não muda o cadastro", none(await as(A, "update alunos set nome = 'z' returning 1")));
chk("Ana não vira personal", denied(await as(A, `insert into personais values('${A}')`)));
chk("ninguém troca a conta de um aluno", denied(await as(C, `update alunos set user_id = '${C}'`)));

// em todas as tabelas
const all = (await db.query("select tablename t, rowsecurity r from pg_tables where schemaname = 'public'")).rows;
chk("13 tabelas", all.length === 13);
for (const { t, r } of all) {
  chk(`proteção ligada: ${t}`, r);
  chk(`sem conta não vê: ${t}`, denied(await as(null, `select * from ${t}`)));
  chk(`conta sem convite não vê: ${t}`, none(await as(X, `select * from ${t}`)));
  chk(`conta sem convite não apaga: ${t}`, none(await as(X, `delete from ${t} returning 1`)));
}
console.log(`${bad ? "FAIL" : "ok  "} regras do banco: ${ok} ok, ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
