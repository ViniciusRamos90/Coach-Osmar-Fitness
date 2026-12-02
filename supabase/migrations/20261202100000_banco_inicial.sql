-- COACH OSMAR — banco inicial. Tudo ou nada: se uma linha falhar, nada é criado.
-- Regra geral: o personal vê tudo; o aluno vê só o que é dele; quem não entrou na conta não vê nada.
begin;

create schema privado;
revoke all on schema privado from public;

-- ---------- Pessoas ----------
-- Quem é personal. Só dá para incluir alguém por aqui, no SQL Editor (nunca pelo app).
create table public.personais (
  user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

create table public.alunos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null, -- preenchido quando o aluno aceita o convite
  nome text not null check (length(trim(nome)) between 1 and 120),
  email text not null check (email = lower(email) and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]{2,}$'),
  telefone text,
  objetivo text,
  altura_cm numeric(5,1) check (altura_cm between 50 and 260),
  peso_inicial_kg numeric(5,1) check (peso_inicial_kg between 20 and 400),
  questionario jsonb, -- respondido uma única vez
  convidado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index alunos_email on public.alunos (email);

-- Anotações do personal ficam separadas para o aluno nunca ler.
create table public.notas_alunos (
  aluno_id uuid primary key references public.alunos(id) on delete cascade,
  texto text not null default '',
  atualizado_em timestamptz not null default now()
);

-- O código do convite não fica guardado, só a "impressão digital" dele.
create table public.convites (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  codigo_hash bytea not null unique,
  expira_em timestamptz not null default now() + interval '7 days',
  usado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index convites_aluno on public.convites (aluno_id);

-- ---------- Treinos montados pelo personal ----------
create table public.planos (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid references public.alunos(id) on delete set null,
  nome text not null,
  situacao text not null default 'draft' check (situacao in ('active', 'draft', 'archived')),
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index planos_aluno on public.planos (aluno_id);
create unique index planos_um_ativo_por_aluno on public.planos (aluno_id) where situacao = 'active';

create table public.sessoes_plano (
  id uuid primary key default gen_random_uuid(),
  plano_id uuid not null references public.planos(id) on delete cascade,
  nome text not null,
  ordem int not null default 0,
  dias_semana smallint[] not null default '{}' check (dias_semana <@ array[0,1,2,3,4,5,6]::smallint[]), -- 0 = segunda
  padroes jsonb, -- séries, repetições e descanso dos exercícios novos
  descanso_entre_exercicios int check (descanso_entre_exercicios in (30, 60, 90, 120)) -- vazio = sem descanso
);
create index sessoes_plano_plano on public.sessoes_plano (plano_id);

create table public.exercicios_plano (
  id uuid primary key default gen_random_uuid(),
  sessao_id uuid not null references public.sessoes_plano(id) on delete cascade,
  exercicio_id text not null, -- código do exercício na biblioteca do app
  ordem int not null default 0,
  series int not null default 3 check (series between 1 and 50),
  rep_min int not null default 8 check (rep_min between 1 and 1000),
  rep_max int not null default 12 check (rep_max between 1 and 1000),
  descanso_segundos int not null default 60 check (descanso_segundos between 0 and 3600),
  observacao text,
  check (rep_max >= rep_min)
);
create index exercicios_plano_sessao on public.exercicios_plano (sessao_id);

-- ---------- O que o aluno registra ----------
create table public.treinos_feitos (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  plano_id uuid references public.planos(id) on delete set null,
  sessao_id uuid references public.sessoes_plano(id) on delete set null,
  nome text not null,
  situacao text not null check (situacao in ('in_progress', 'completed', 'interrupted', 'cancelled')),
  plano_do_dia jsonb, -- cópia do treino como estava no dia
  inicio timestamptz not null,
  fim timestamptz check (fim >= inicio),
  atualizado_em timestamptz not null default now()
);
create index treinos_feitos_aluno on public.treinos_feitos (aluno_id, inicio desc);

create table public.series_feitas (
  id uuid primary key default gen_random_uuid(),
  treino_id uuid not null references public.treinos_feitos(id) on delete cascade,
  exercicio_id text not null,
  numero int not null check (numero > 0),
  repeticoes int not null check (repeticoes >= 0),
  carga numeric(7,2) not null check (carga >= 0),
  unidade text not null default 'kg' check (unidade in ('kg', 'lb')),
  situacao text not null check (situacao in ('done', 'skipped')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (treino_id, exercicio_id, numero)
);

create table public.atividades (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  nome text not null,
  data date not null,
  hora_inicio time,
  duracao_minutos int not null default 0 check (duracao_minutos >= 0),
  grupos text[] not null default '{}',
  exercicios jsonb not null default '[]',
  calorias int check (calorias >= 0),
  situacao text not null check (situacao in ('concluido', 'nao_realizado', 'planejado')),
  observacao text,
  atualizado_em timestamptz not null default now()
);
create index atividades_aluno on public.atividades (aluno_id, data desc);

create table public.medidas (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  data date not null,
  peso_kg numeric(5,1) check (peso_kg > 0),
  cintura_cm numeric(5,1) check (cintura_cm > 0),
  abdomen_cm numeric(5,1) check (abdomen_cm > 0),
  peito_cm numeric(5,1) check (peito_cm > 0),
  quadril_cm numeric(5,1) check (quadril_cm > 0),
  braco_cm numeric(5,1) check (braco_cm > 0),
  coxa_cm numeric(5,1) check (coxa_cm > 0),
  observacao text,
  atualizado_em timestamptz not null default now()
);
create index medidas_aluno on public.medidas (aluno_id, data desc);

-- ---------- Preferências ----------
create table public.favoritos (
  user_id uuid not null references auth.users(id) on delete cascade,
  exercicio_id text not null,
  primary key (user_id, exercicio_id)
);
create table public.ajustes_exercicios (
  exercicio_id text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);

-- ---------- Funções de apoio ----------
create function privado.sou_personal() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.personais where user_id = (select auth.uid())) $$;

create function privado.meu_aluno() returns uuid language sql stable security definer set search_path = '' as
$$ select id from public.alunos where user_id = (select auth.uid()) $$;

-- Plano que eu posso ver: personal, qualquer um; aluno, só o ativo dele (rascunho não).
create function privado.vejo_plano(p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select privado.sou_personal() or exists (
     select 1 from public.planos where id = p and situacao = 'active' and aluno_id = privado.meu_aluno()) $$;

create function privado.vejo_sessao(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sessoes_plano where id = s and privado.vejo_plano(plano_id)) $$;

create function privado.meu_treino(t uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.treinos_feitos where id = t and aluno_id = privado.meu_aluno()) $$;

create function privado.marcar_atualizacao() returns trigger language plpgsql set search_path = '' as
$$ begin new.atualizado_em := now(); return new; end $$;

revoke all on all functions in schema privado from public;
grant usage on schema privado to authenticated;
grant execute on function privado.sou_personal(), privado.meu_aluno(), privado.vejo_plano(uuid),
  privado.vejo_sessao(uuid), privado.meu_treino(uuid) to authenticated;

do $$ declare t text; begin
  foreach t in array array['alunos','notas_alunos','planos','treinos_feitos','series_feitas','atividades','medidas','ajustes_exercicios'] loop
    execute format('create trigger atualizacao before update on public.%I for each row execute function privado.marcar_atualizacao()', t);
  end loop;
end $$;

-- ---------- Trancas: liga a proteção em todas as tabelas ----------
do $$ declare t text; begin
  foreach t in array array['personais','alunos','notas_alunos','convites','planos','sessoes_plano','exercicios_plano',
    'treinos_feitos','series_feitas','atividades','medidas','favoritos','ajustes_exercicios'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

grant select on public.personais, public.convites to authenticated;
grant delete on public.convites to authenticated;
grant select, insert, update, delete on public.notas_alunos, public.planos, public.sessoes_plano,
  public.exercicios_plano, public.treinos_feitos, public.series_feitas, public.atividades, public.medidas,
  public.favoritos, public.ajustes_exercicios to authenticated;
-- No cadastro do aluno, ninguém mexe em "user_id": ligar a conta ao aluno só é possível aceitando um convite.
grant select, delete on public.alunos to authenticated;
grant insert (id, nome, email, telefone, objetivo, convidado_em) on public.alunos to authenticated;
grant update (nome, email, telefone, objetivo, convidado_em) on public.alunos to authenticated;

-- ---------- Quem pode o quê ----------
create policy "vejo se sou personal" on public.personais for select to authenticated using (user_id = (select auth.uid()));

create policy "personal cuida dos alunos" on public.alunos for all to authenticated
  using ((select privado.sou_personal())) with check ((select privado.sou_personal()));
create policy "aluno ve o proprio cadastro" on public.alunos for select to authenticated using (user_id = (select auth.uid()));

create policy "so o personal" on public.notas_alunos for all to authenticated
  using ((select privado.sou_personal())) with check ((select privado.sou_personal()));
create policy "personal ve convites" on public.convites for select to authenticated using ((select privado.sou_personal()));
create policy "personal cancela convites" on public.convites for delete to authenticated using ((select privado.sou_personal()));

create policy "personal monta" on public.planos for all to authenticated
  using ((select privado.sou_personal())) with check ((select privado.sou_personal()));
create policy "aluno ve o treino ativo dele" on public.planos for select to authenticated
  using (situacao = 'active' and aluno_id = (select privado.meu_aluno()));
create policy "personal monta" on public.sessoes_plano for all to authenticated
  using ((select privado.sou_personal())) with check ((select privado.sou_personal()));
create policy "aluno ve o treino ativo dele" on public.sessoes_plano for select to authenticated using (privado.vejo_plano(plano_id));
create policy "personal monta" on public.exercicios_plano for all to authenticated
  using ((select privado.sou_personal())) with check ((select privado.sou_personal()));
create policy "aluno ve o treino ativo dele" on public.exercicios_plano for select to authenticated using (privado.vejo_sessao(sessao_id));

do $$ declare t text; begin
  foreach t in array array['treinos_feitos','atividades','medidas'] loop
    execute format('create policy "aluno cuida do que e dele" on public.%I for all to authenticated using (aluno_id = (select privado.meu_aluno())) with check (aluno_id = (select privado.meu_aluno()))', t);
    execute format('create policy "personal consulta" on public.%I for select to authenticated using ((select privado.sou_personal()))', t);
  end loop;
end $$;
create policy "aluno cuida do que e dele" on public.series_feitas for all to authenticated
  using (privado.meu_treino(treino_id)) with check (privado.meu_treino(treino_id));
create policy "personal consulta" on public.series_feitas for select to authenticated using ((select privado.sou_personal()));

create policy "cada um tem os seus" on public.favoritos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "so o personal" on public.ajustes_exercicios for all to authenticated
  using ((select privado.sou_personal())) with check ((select privado.sou_personal()));

-- ---------- Convite e questionário ----------
-- O personal gera um link novo; os links anteriores ainda não usados deixam de valer.
create function public.criar_convite(aluno uuid) returns text language plpgsql security definer set search_path = '' as $$
declare codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not privado.sou_personal() then raise exception 'Só o personal pode convidar.'; end if;
  perform 1 from public.alunos where id = aluno and user_id is null for update;
  if not found then raise exception 'Aluno não encontrado ou já cadastrado.'; end if;
  delete from public.convites where aluno_id = aluno and usado_em is null;
  insert into public.convites (aluno_id, codigo_hash) values (aluno, sha256(convert_to(codigo, 'UTF8')));
  return codigo;
end $$;

-- Boas-vindas do link: só quem tem o código válido vê o nome e o e-mail.
create function public.ver_convite(codigo text) returns table (nome text, email text) language sql stable security definer set search_path = '' as $$
  select a.nome, a.email from public.convites c join public.alunos a on a.id = c.aluno_id
  where c.codigo_hash = sha256(convert_to(codigo, 'UTF8')) and c.usado_em is null and c.expira_em > now() and a.user_id is null
$$;

-- Liga a conta ao aluno: código válido, nunca usado, e o mesmo e-mail do cadastro, já confirmado.
create function public.aceitar_convite(codigo text) returns uuid language plpgsql security definer set search_path = '' as $$
declare convite public.convites; meu_email text;
begin
  select lower(u.email) into meu_email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if meu_email is null then raise exception 'Confirme seu e-mail antes de continuar.'; end if;
  select * into convite from public.convites c where c.codigo_hash = sha256(convert_to(codigo, 'UTF8')) for update;
  if not found or convite.usado_em is not null or convite.expira_em <= now() then
    raise exception 'Convite inválido ou vencido. Peça um novo ao seu personal.';
  end if;
  update public.alunos set user_id = auth.uid() where id = convite.aluno_id and user_id is null and email = meu_email;
  if not found then raise exception 'Este convite é de outro e-mail.'; end if;
  update public.convites set usado_em = now() where id = convite.id;
  return convite.aluno_id;
end $$;

-- O questionário só pode ser respondido uma vez.
create function public.salvar_questionario(respostas jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if respostas is null or jsonb_typeof(respostas) <> 'object' then raise exception 'Respostas inválidas.'; end if;
  update public.alunos set questionario = respostas,
    altura_cm = coalesce((respostas->>'heightCm')::numeric, altura_cm),
    peso_inicial_kg = coalesce((respostas->>'weightKg')::numeric, peso_inicial_kg)
  where user_id = auth.uid() and questionario is null;
  if not found then raise exception 'Questionário já respondido ou aluno sem cadastro.'; end if;
end $$;

revoke all on function public.criar_convite(uuid), public.ver_convite(text), public.aceitar_convite(text), public.salvar_questionario(jsonb) from public, anon, authenticated;
grant execute on function public.ver_convite(text) to anon, authenticated;
grant execute on function public.criar_convite(uuid), public.aceitar_convite(text), public.salvar_questionario(jsonb) to authenticated;

commit;
