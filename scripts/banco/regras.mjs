// Testa as regras de acesso do banco num Postgres de mentira (PGlite), sem tocar no Supabase.
// Uso: node scripts/banco/regras.mjs
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";

const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, encrypted_password text, updated_at timestamptz); create table auth.sessions(id serial primary key, user_id uuid);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated;`);
for (const f of fs.readdirSync("supabase/migrations").sort()) await db.exec(fs.readFileSync(`supabase/migrations/${f}`, "utf8"));

const [C, A, B, X, N, D, O, E] = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `00000000-0000-0000-0000-00000000000${n}`); // personal, Ana, Bia, estranho, e-mail não confirmado, outro personal, dono, conta nova
await db.exec(`insert into auth.users values('${C}','c@x.com',now()),('${A}','ana@x.com',now()),('${B}','bia@x.com',now()),('${X}','x@x.com',now()),('${N}','nao@x.com',null),('${D}','d@x.com',now()),('${O}','o@x.com',now()),('${E}','e@x.com',now())`);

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

// dono e personals entram por link de uso único
const link = (await db.query("select privado.link_de_dono('https://app.x/') l")).rows[0].l;
const own = link.split("#")[1];
chk("link do dono", link === "https://app.x/personal#" + own && own.length === 64);
chk("app não cria link de dono", denied(await as(X, "select privado.link_de_dono('x')")));
chk("e-mail não confirmado não vira personal", /Confirme/.test(await as(N, `select aceitar_convite_personal('${own}','N')`)));
chk("código inventado não vira personal", /inválido/.test(await as(X, "select aceitar_convite_personal('x','X')")));
chk("sem nome não vira personal", /Informe seu nome/.test(await as(O, `select aceitar_convite_personal('${own}',' ')`)));
chk("dono entra", !err(await as(O, `select aceitar_convite_personal('${own}','Dono')`)) && n(await as(O, "select * from donos")) === 1);
chk("link do dono não vale duas vezes", /inválido/.test(await as(X, `select aceitar_convite_personal('${own}','X')`)));
const coachCode = async () => one(await as(O, "select convidar_personal() c")).c;
for (const [id, nome] of [[C, "Osmar"], [D, "Outro"]]) {
  const c = await coachCode();
  chk("convite de personal vale: " + nome, one(await as(null, `select convite_personal_vale('${c}') v`)).v === true);
  chk("personal entra: " + nome, !err(await as(id, `select aceitar_convite_personal('${c}','${nome}')`)));
  chk("convite de personal usado não vale: " + nome, one(await as(null, `select convite_personal_vale('${c}') v`)).v === false);
}
const marcado = one(await as(O, "select convidar_personal('Marca Pronta', 'data:image/png;base64,AAAA') c")).c;
chk("convite mostra a marca", one(await as(null, `select * from ver_convite_personal('${marcado}')`)).marca === "Marca Pronta");
chk("convite sem código não mostra nada", none(await as(null, "select * from ver_convite_personal('x')")));
chk("logo do convite só imagem", err(await as(O, "select convidar_personal('X', 'data:text/html;base64,AAAA')")));
chk("conta nasce com a marca do convite", !err(await as(E, `select aceitar_convite_personal('${marcado}','Nova')`)) && (await db.query(`select marca, logo from personais where user_id = '${E}'`)).rows[0]?.marca === "Marca Pronta");
chk("convite com marca usado não mostra nada", none(await as(null, `select * from ver_convite_personal('${marcado}')`)));
await db.exec(`delete from personais where user_id = '${E}'`);
chk("personal não vira dono", none(await as(C, "select * from donos")));
chk("personal não convida personal", /Só o dono/.test(await as(C, "select convidar_personal()")));
const late = await coachCode();
await db.exec("update convites_personal set expira_em = now() - interval '1 day' where usado_em is null");
chk("convite de personal vencido", /vencido/.test(await as(E, `select aceitar_convite_personal('${late}','E')`)));
chk("dono vê a lista de personals", n(await as(O, "select * from listar_personals()")) === 3);
chk("personal não vê a lista", none(await as(C, "select * from listar_personals()")));
chk("personal não vê outro personal", n(await as(C, "select * from personais")) === 1);
chk("personal muda a própria marca", n(await as(C, "update personais set marca = 'Coach Osmar', logo = 'data:image/png;base64,AAAA' returning 1")) === 1);
chk("logo só imagem", err(await as(C, "update personais set logo = 'data:text/html;base64,AAAA'")));
chk("personal não se desbloqueia", denied(await as(C, "update personais set bloqueado_em = null")));
chk("aluno não é de outro personal", denied(await as(C, `insert into alunos(nome,personal_id) values('z','${D}')`)));

const newStudent = async (nome) => one(await as(C, `insert into alunos(nome) values('${nome}') returning id`));
const a = await newStudent("Ana"), b = await newStudent("Bia"), x = await newStudent("Nao");

// convites
const code = async (i) => one(await as(C, `select criar_convite('${i}') c`)).c;
const old = await code(a.id), ca = await code(a.id), cb = await code(b.id), cx = await code(x.id);
chk("convite antigo deixa de valer", none(await as(null, `select * from ver_convite('${old}')`)));
chk("boas-vindas com código válido", n(await as(null, `select * from ver_convite('${ca}')`)) === 1);
chk("código inventado não mostra nada", none(await as(null, `select * from ver_convite('x')`)));
chk("aluno não convida", /Só o personal/.test(await as(A, `select criar_convite('${a.id}')`)));
chk("sem conta não convida", denied(await as(null, `select criar_convite('${a.id}')`)));
chk("boas-vindas com a marca do personal", one(await as(null, `select * from ver_convite('${ca}')`)).marca === "Coach Osmar");
chk("outro personal não convida", /Só o personal/.test(await as(D, `select criar_convite('${a.id}')`)));
chk("e-mail não confirmado não aceita", /Confirme/.test(await as(N, `select aceitar_convite('${cx}')`)));
chk("Ana aceita", n(await as(A, `select aceitar_convite('${ca}')`)) === 1);
chk("e-mail do aluno entra no cadastro", one(await as(C, `select email from alunos where id = '${a.id}'`)).email === "ana@x.com");
chk("aluno vê a marca do personal dele", one(await as(A, "select * from minha_marca()")).marca === "Coach Osmar");
chk("conta de aluno não aceita outro convite", /já é de um aluno/.test(await as(A, `select aceitar_convite('${cb}')`)));
chk("convite não vale duas vezes", /inválido/.test(await as(E, `select aceitar_convite('${ca}')`)));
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

// outro personal e o dono não veem nada dos alunos do Osmar
for (const who of [["outro personal", D], ["dono", O]]) {
  for (const t of ["alunos", "notas_alunos", "convites", "planos", "sessoes_plano", "exercicios_plano", "treinos_feitos", "series_feitas", "medidas", "atividades", "favoritos", "ajustes_exercicios"]) {
    chk(`${who[0]} não vê: ${t}`, none(await as(who[1], `select * from ${t}`)));
    chk(`${who[0]} não apaga: ${t}`, none(await as(who[1], `delete from ${t} returning 1`)));
  }
  chk(`${who[0]} não põe exercício no treino do Osmar`, denied(await as(who[1], `insert into exercicios_plano(sessao_id,exercicio_id) values('${ses[0].id}','lib-9')`)));
  chk(`${who[0]} não dá treino ao aluno do Osmar`, err(await as(who[1], `insert into planos(aluno_id,nome) values('${a.id}','invasor')`)));
  chk(`${who[0]} não anota do aluno do Osmar`, denied(await as(who[1], `insert into notas_alunos values('${b.id}','x')`)));
}
chk("personal não bloqueia", /Só o dono/.test(await as(C, `select bloquear_personal('${D}',true)`)));
chk("dono não se bloqueia", /própria conta/.test(await as(O, `select bloquear_personal('${O}',true)`)));
chk("dono bloqueia", !err(await as(O, `select bloquear_personal('${C}',true)`)));
for (const t of ["alunos", "planos", "medidas", "exercicios_plano", "notas_alunos"]) chk("personal bloqueado não vê: " + t, none(await as(C, `select * from ${t}`)));
chk("bloqueado não volta com convite", /bloqueada/.test(await as(C, `select aceitar_convite_personal('${await coachCode()}','Osmar')`)));
chk("aluno do bloqueado continua com o treino", n(await as(A, "select * from planos")) === 1);
chk("dono desbloqueia", !err(await as(O, `select bloquear_personal('${C}',false)`)) && n(await as(C, "select * from alunos")) === 3);

// em todas as tabelas
const all = (await db.query("select tablename t, rowsecurity r from pg_tables where schemaname = 'public'")).rows;
chk("16 tabelas", all.length === 16);
for (const { t, r } of all) {
  chk(`proteção ligada: ${t}`, r);
  chk(`sem conta não vê: ${t}`, denied(await as(null, `select * from ${t}`)));
  chk(`conta sem convite não vê: ${t}`, none(await as(X, `select * from ${t}`)));
  chk(`conta sem convite não apaga: ${t}`, none(await as(X, `delete from ${t} returning 1`)));
}
// salvar e ler pelo app
const q = (o) => "'" + JSON.stringify(o).replace(/'/g, "''") + "'::jsonb";
const id = (n) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`;
const planoDe = (aluno, over = {}) => ({ id: id(1), aluno_id: aluno, nome: "Novo", situacao: "active", ordem: 0, criado_em: "2026-12-01T00:00:00Z", sessoes: [
  { id: id(2), nome: "A", dias: [0, 3], padroes: { targetSets: 3 }, entre: 90, exercicios: [{ id: id(3), exercicio: "lib-0001", ordem: 0, series: 3, min: 8, max: 12, descanso: 60, obs: "ok" }] },
  { id: id(4), nome: "B", dias: [], padroes: null, entre: null, exercicios: [] }], ...over });
chk("personal salva treino e o anterior vira rascunho", !err(await as(C, `select salvar_plano(${q(planoDe(a.id))})`)) && n(await as(C, `select 1 from planos where aluno_id = '${a.id}' and situacao = 'active'`)) === 1);
let dele = one(await as(A, "select dados_do_aluno() d")).d;
chk("aluno recebe o treino novo", dele.planos.length === 1 && dele.planos[0].id === id(1) && dele.planos[0].sessoes[0].exercicios[0].exercicio === "lib-0001" && dele.planos[0].sessoes[0].entre === 90);
const feito = { id: id(10), plano_id: id(1), sessao_id: id(2), nome: "T", situacao: "completed", inicio: "2026-12-02T10:00:00Z", fim: "2026-12-02T11:00:00Z", plano_do_dia: { plan: [] }, series: [{ id: id(11), exercicio: "lib-0001", numero: 1, reps: 10, carga: 20.5, unidade: "kg", situacao: "done", criado_em: "2026-12-02T10:05:00Z" }] };
chk("aluno salva treino feito (duas vezes não duplica)", !err(await as(A, `select salvar_treino(${q(feito)})`)) && !err(await as(A, `select salvar_treino(${q(feito)})`)));
chk("salvar de novo mantém os códigos A/B", !err(await as(C, `select salvar_plano(${q(planoDe(a.id, { nome: "Editado" }))})`)) && n(await as(A, `select 1 from treinos_feitos where sessao_id = '${id(2)}'`)) === 1);
chk("aluno salva atividade e medida", !err(await as(A, `select salvar_atividade(${q({ id: id(20), nome: "Corrida", data: "2026-12-01", duracao: 30, grupos: ["cardio"], exercicios: [], situacao: "concluido" })})`)) && !err(await as(A, `select salvar_medida(${q({ id: id(21), data: "2026-12-01", peso: 70.2 })})`)));
dele = one(await as(A, "select dados_do_aluno() d")).d;
chk("aluno lê tudo o que salvou", dele.treinos.find((t) => t.id === id(10))?.series[0].carga === 20.5 && dele.atividades.some((t) => t.id === id(20)) && dele.medidas.some((t) => t.id === id(21)));
chk("dados do aluno não trazem anotações do personal", !JSON.stringify(dele).includes("segredo"));
for (const [nome, sql] of [["treino do personal", `select salvar_plano(${q(planoDe(b.id))})`], ["treino feito", `select salvar_treino(${q(feito)})`], ["medida", `select salvar_medida(${q({ id: id(21), data: "2026-12-01", peso: 1 })})`], ["atividade", `select salvar_atividade(${q({ id: id(20), nome: "x", data: "2026-12-01", duracao: 1, grupos: [], exercicios: [], situacao: "concluido" })})`]])
  chk("outra aluna não altera: " + nome, err(await as(B, sql)));
chk("outro personal não altera o treino", err(await as(D, `select salvar_plano(${q(planoDe(null))})`)));
chk("outro personal não altera o aluno", err(await as(D, `select salvar_aluno(${q({ id: a.id, nome: "Roubada" })})`)));
chk("personal não dá treino a aluno de outro", err(await as(D, `select salvar_plano(${q(planoDe(a.id, { id: id(30), sessoes: [] }))})`)) && n(await as(A, "select 1 from planos")) === 1);
chk("sessão de outro personal não é tomada", err(await as(D, `select salvar_plano(${q(planoDe(null, { id: id(31), situacao: "draft" }))})`)));
chk("aluno não salva treino do personal", err(await as(A, `select salvar_plano(${q(planoDe(a.id))})`)));
const doC = one(await as(C, "select dados_do_personal() d")).d, doD = one(await as(D, "select dados_do_personal() d")).d;
chk("personal lê os seus", doC.alunos.length === 3 && doC.planos.some((x) => x.nome === "Editado") && doC.alunos.find((x) => x.id === a.id).notas === "segredo");
chk("outro personal lê vazio", doD.alunos.length === 0 && doD.planos.length === 0);
chk("aluno não lê dados de personal", one(await as(A, "select dados_do_personal() d")).d === null);
chk("estranho lê vazio", one(await as(X, "select dados_do_aluno() d")).d === null);
chk("sem conta não chama", denied(await as(null, "select dados_do_aluno()")) && denied(await as(null, `select salvar_aluno('{}')`)));
chk("favoritar e tirar", !err(await as(A, "select favoritar('lib-0002', true)")) && !err(await as(A, "select favoritar('lib-0002', true)")) && n(await as(A, "select 1 from favoritos")) === 2 && !err(await as(A, "select favoritar('lib-0002', false)")) && n(await as(A, "select 1 from favoritos")) === 1);

// link de nova senha
const senhaDe = async (u) => (await db.query(`select encrypted_password = extensions.crypt('nova-senha-1', encrypted_password) ok from auth.users where id = '${u}'`)).rows[0].ok;
chk("outro personal não gera senha do aluno", /Só o personal/.test(await as(D, `select link_senha_aluno('${a.id}')`)));
chk("dono não gera senha de aluno", /Só o personal/.test(await as(O, `select link_senha_aluno('${a.id}')`)));
chk("aluno não gera senha", /Só o personal/.test(await as(A, `select link_senha_aluno('${a.id}')`)));
chk("personal não gera senha de personal", /Só o dono/.test(await as(C, `select link_senha_personal('${D}')`)));
chk("dono não gera senha de quem não é personal", /Não dá/.test(await as(O, `select link_senha_personal('${A}')`)));
chk("app não usa a saída de emergência", denied(await as(O, "select privado.link_de_senha('c@x.com','x')")));
chk("app não fabrica link de senha", denied(await as(C, `select privado.novo_link_senha('${D}',false)`)));
const s0 = one(await as(C, `select link_senha_aluno('${a.id}') c`)).c, s1 = one(await as(C, `select link_senha_aluno('${a.id}') c`)).c;
await db.exec(`insert into auth.sessions(user_id) values('${A}'),('${B}')`);
chk("link de senha antigo cai", /inválido/.test(await as(null, `select redefinir_senha('${s0}','nova-senha-1')`)));
chk("senha curta não passa", /8 a 72/.test(await as(null, `select redefinir_senha('${s1}','123')`)));
chk("código inventado não troca senha", /inválido/.test(await as(null, "select redefinir_senha('x','nova-senha-1')")));
chk("troca a senha", !err(await as(null, `select redefinir_senha('${s1}','nova-senha-1')`)) && (await senhaDe(A)) === true && (await senhaDe(B)) !== true);
chk("troca desconecta só essa conta", (await db.query("select user_id from auth.sessions")).rows.every((r) => r.user_id === B));
chk("link de senha não vale duas vezes", /inválido/.test(await as(null, `select redefinir_senha('${s1}','outra-senha-1')`)));
const s2 = one(await as(C, `select link_senha_aluno('${a.id}') c`)).c;
await db.exec("update links_senha set expira_em = now() where usado_em is null");
chk("link de senha vencido", /vencido/.test(await as(null, `select redefinir_senha('${s2}','nova-senha-2')`)));
const s3 = one(await as(C, `select link_senha_aluno('${b.id}') c`)).c;
await db.exec(`insert into personais(user_id,nome) values('${B}','Bia personal')`);
chk("personal não toma a conta de outro personal (gerar)", /também é de um personal/.test(await as(C, `select link_senha_aluno('${b.id}')`)));
chk("personal não toma a conta de outro personal (usar)", /inválido/.test(await as(null, `select redefinir_senha('${s3}','nova-senha-1')`)));
chk("dono gera senha de personal", !err(await as(null, `select redefinir_senha('${one(await as(O, `select link_senha_personal('${D}') c`)).c}','nova-senha-1')`)) && (await senhaDe(D)) === true);
chk("saída de emergência do dono", /^https:\/\/app.x\/nova-senha#[0-9a-f]{64}$/.test((await db.query("select privado.link_de_senha(' O@x.com','https://app.x/') l")).rows[0].l));

chk("excluir aluno apaga o histórico e solta o treino", n(await as(C, `delete from alunos where id = '${a.id}' returning 1`)) === 1 && none(await as(C, "select * from treinos_feitos")) && n(await as(C, "select * from planos where aluno_id is null")) === 3);
console.log(`${bad ? "FAIL" : "ok  "} regras do banco: ${ok} ok, ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
