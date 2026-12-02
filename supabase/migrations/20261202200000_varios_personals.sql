-- VÁRIOS PERSONALS — cada personal vê só os alunos dele; o dono convida e bloqueia personals, sem ver alunos.
-- Tudo ou nada: se uma linha falhar, nada muda.
begin;

-- ---------- Dono, personals e convites de personal ----------
create table public.donos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

alter table public.personais
  add column nome text not null default '' check (length(nome) <= 120),
  add column marca text check (length(marca) <= 60), -- nome que o aluno vê
  add column logo text check (length(logo) <= 300000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$'),
  add column bloqueado_em timestamptz;

create table public.convites_personal (
  id uuid primary key default gen_random_uuid(),
  codigo_hash bytea not null unique, -- só a "impressão digital" do código
  vira_dono boolean not null default false,
  expira_em timestamptz not null default now() + interval '7 days',
  usado_em timestamptz,
  usado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now()
);

-- ---------- Cada aluno e cada treino tem o seu personal ----------
alter table public.alunos
  add column personal_id uuid not null default auth.uid() references public.personais(user_id) on delete restrict,
  alter column email drop not null, -- é o aluno que informa o e-mail, ao aceitar o convite
  add constraint alunos_id_personal unique (id, personal_id);
drop index public.alunos_email;
create index alunos_personal on public.alunos (personal_id);

alter table public.planos
  add column personal_id uuid not null default auth.uid() references public.personais(user_id) on delete restrict,
  drop constraint planos_aluno_id_fkey,
  add constraint planos_aluno_do_personal foreign key (aluno_id, personal_id)
    references public.alunos (id, personal_id) on delete set null (aluno_id); -- o treino só pode ir para aluno do mesmo personal
create index planos_personal on public.planos (personal_id);

alter table public.ajustes_exercicios
  add column personal_id uuid not null default auth.uid() references public.personais(user_id) on delete cascade,
  drop constraint ajustes_exercicios_pkey,
  add primary key (personal_id, exercicio_id);

-- ---------- Regras antigas saem ----------
do $$ declare r record; begin
  for r in select tablename, policyname from pg_policies where schemaname = 'public' and (
    policyname like 'personal %' or policyname in ('so o personal', 'vejo se sou personal')) loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ---------- Funções de apoio ----------
create or replace function privado.sou_personal() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.personais where user_id = (select auth.uid()) and bloqueado_em is null) $$;

create function privado.sou_dono() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.donos where user_id = (select auth.uid())) $$;

create function privado.aluno_meu(a uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select privado.sou_personal() and exists (select 1 from public.alunos where id = a and personal_id = (select auth.uid())) $$;

create function privado.monto_plano(p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select privado.sou_personal() and exists (select 1 from public.planos where id = p and personal_id = (select auth.uid())) $$;

create function privado.monto_sessao(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sessoes_plano where id = s and privado.monto_plano(plano_id)) $$;

create or replace function privado.vejo_plano(p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select privado.monto_plano(p) or exists (
     select 1 from public.planos where id = p and situacao = 'active' and aluno_id = privado.meu_aluno()) $$;

create function privado.treino_de_aluno_meu(t uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.treinos_feitos where id = t and privado.aluno_meu(aluno_id)) $$;

-- Link que cria um dono. Só funciona no SQL Editor; o app não consegue chamar.
create function privado.link_de_dono(endereco text) returns text language plpgsql security definer set search_path = '' as $$
declare codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from public.convites_personal where vira_dono and usado_em is null;
  insert into public.convites_personal (codigo_hash, vira_dono) values (sha256(convert_to(codigo, 'UTF8')), true);
  return rtrim(endereco, '/') || '/personal#' || codigo;
end $$;

revoke all on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.sou_personal(), privado.sou_dono(), privado.meu_aluno(), privado.aluno_meu(uuid),
  privado.monto_plano(uuid), privado.monto_sessao(uuid), privado.vejo_plano(uuid), privado.vejo_sessao(uuid),
  privado.meu_treino(uuid), privado.treino_de_aluno_meu(uuid) to authenticated;

-- ---------- Trancas das tabelas novas ----------
alter table public.donos enable row level security;
alter table public.convites_personal enable row level security;
revoke all on public.donos, public.convites_personal from anon, authenticated;
grant all on public.donos, public.convites_personal to service_role;
grant select on public.donos, public.convites_personal to authenticated;
grant delete on public.convites_personal to authenticated;
grant update (nome, marca, logo) on public.personais to authenticated;
-- personal_id do aluno é sempre quem cadastrou; e-mail só entra quando o aluno aceita o convite.
revoke insert (email), update (email) on public.alunos from authenticated;

-- ---------- Regras novas ----------
create policy "vejo se sou dono" on public.donos for select to authenticated using (user_id = (select auth.uid()));
create policy "dono ve convites" on public.convites_personal for select to authenticated using ((select privado.sou_dono()));
create policy "dono cancela convites" on public.convites_personal for delete to authenticated using ((select privado.sou_dono()) and usado_em is null);

create policy "personal ve o proprio cadastro" on public.personais for select to authenticated using (user_id = (select auth.uid()));
create policy "dono ve os personals" on public.personais for select to authenticated using ((select privado.sou_dono()));
create policy "personal edita a propria marca" on public.personais for update to authenticated
  using (user_id = (select auth.uid()) and bloqueado_em is null) with check (user_id = (select auth.uid()) and bloqueado_em is null);

create policy "personal cuida dos alunos dele" on public.alunos for all to authenticated
  using (personal_id = (select auth.uid()) and (select privado.sou_personal()))
  with check (personal_id = (select auth.uid()) and (select privado.sou_personal()));
create policy "personal anota dos alunos dele" on public.notas_alunos for all to authenticated
  using (privado.aluno_meu(aluno_id)) with check (privado.aluno_meu(aluno_id));
create policy "personal ve convites dos alunos dele" on public.convites for select to authenticated using (privado.aluno_meu(aluno_id));
create policy "personal cancela convites dos alunos dele" on public.convites for delete to authenticated using (privado.aluno_meu(aluno_id));

create policy "personal monta os treinos dele" on public.planos for all to authenticated
  using (personal_id = (select auth.uid()) and (select privado.sou_personal()))
  with check (personal_id = (select auth.uid()) and (select privado.sou_personal()));
create policy "personal monta os treinos dele" on public.sessoes_plano for all to authenticated
  using (privado.monto_plano(plano_id)) with check (privado.monto_plano(plano_id));
create policy "personal monta os treinos dele" on public.exercicios_plano for all to authenticated
  using (privado.monto_sessao(sessao_id)) with check (privado.monto_sessao(sessao_id));

do $$ declare t text; begin
  foreach t in array array['treinos_feitos','atividades','medidas'] loop
    execute format('create policy "personal consulta os alunos dele" on public.%I for select to authenticated using (privado.aluno_meu(aluno_id))', t);
  end loop;
end $$;
create policy "personal consulta os alunos dele" on public.series_feitas for select to authenticated using (privado.treino_de_aluno_meu(treino_id));
create policy "personal tem os seus ajustes" on public.ajustes_exercicios for all to authenticated
  using (personal_id = (select auth.uid()) and (select privado.sou_personal()))
  with check (personal_id = (select auth.uid()) and (select privado.sou_personal()));

-- ---------- Convite do aluno (cada personal convida os seus) ----------
create or replace function public.criar_convite(aluno uuid) returns text language plpgsql security definer set search_path = '' as $$
declare codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not privado.aluno_meu(aluno) then raise exception 'Só o personal deste aluno pode convidar.'; end if;
  perform 1 from public.alunos where id = aluno and user_id is null for update;
  if not found then raise exception 'Este aluno já fez o cadastro.'; end if;
  delete from public.convites where aluno_id = aluno and usado_em is null;
  insert into public.convites (aluno_id, codigo_hash) values (aluno, sha256(convert_to(codigo, 'UTF8')));
  return codigo;
end $$;

drop function public.ver_convite(text);
create function public.ver_convite(codigo text) returns table (nome text, marca text, logo text) language sql stable security definer set search_path = '' as $$
  select a.nome, coalesce(p.marca, p.nome), p.logo
  from public.convites c join public.alunos a on a.id = c.aluno_id join public.personais p on p.user_id = a.personal_id
  where c.codigo_hash = sha256(convert_to(codigo, 'UTF8')) and c.usado_em is null and c.expira_em > now()
    and a.user_id is null and p.bloqueado_em is null
$$;

-- O link é a prova: o aluno entra com o e-mail que ele escolher.
create or replace function public.aceitar_convite(codigo text) returns uuid language plpgsql security definer set search_path = '' as $$
declare convite public.convites; meu_email text;
begin
  select lower(u.email) into meu_email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if meu_email is null then raise exception 'Confirme seu e-mail antes de continuar.'; end if;
  if privado.meu_aluno() is not null then raise exception 'Esta conta já é de um aluno.'; end if;
  select c.* into convite from public.convites c
    join public.alunos a on a.id = c.aluno_id join public.personais p on p.user_id = a.personal_id
    where c.codigo_hash = sha256(convert_to(codigo, 'UTF8')) and p.bloqueado_em is null for update of c;
  if not found or convite.usado_em is not null or convite.expira_em <= now() then
    raise exception 'Convite inválido ou vencido. Peça um novo ao seu personal.';
  end if;
  update public.alunos set user_id = auth.uid(), email = meu_email where id = convite.aluno_id and user_id is null;
  if not found then raise exception 'Este convite já foi usado.'; end if;
  update public.convites set usado_em = now() where id = convite.id;
  return convite.aluno_id;
end $$;

-- Nome e logo do personal do aluno, para o app mostrar a marca certa.
create function public.minha_marca() returns table (marca text, logo text) language sql stable security definer set search_path = '' as $$
  select coalesce(p.marca, p.nome), p.logo from public.alunos a join public.personais p on p.user_id = a.personal_id where a.user_id = auth.uid()
$$;

-- ---------- Convite de personal (só o dono) ----------
create function public.convidar_personal() returns text language plpgsql security definer set search_path = '' as $$
declare codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not privado.sou_dono() then raise exception 'Só o dono pode convidar um personal.'; end if;
  insert into public.convites_personal (codigo_hash) values (sha256(convert_to(codigo, 'UTF8')));
  return codigo;
end $$;

create function public.convite_personal_vale(codigo text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.convites_personal c
    where c.codigo_hash = sha256(convert_to(codigo, 'UTF8')) and c.usado_em is null and c.expira_em > now())
$$;

create function public.aceitar_convite_personal(codigo text, nome text) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare convite public.convites_personal;
begin
  if not exists (select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null) then
    raise exception 'Confirme seu e-mail antes de continuar.';
  end if;
  if length(trim(coalesce(nome, ''))) not between 1 and 120 then raise exception 'Informe seu nome.'; end if;
  select c.* into convite from public.convites_personal c where c.codigo_hash = sha256(convert_to(codigo, 'UTF8')) for update;
  if not found or convite.usado_em is not null or convite.expira_em <= now() then
    raise exception 'Convite inválido ou vencido. Peça um novo.';
  end if;
  if exists (select 1 from public.personais p where p.user_id = auth.uid() and p.bloqueado_em is not null) then
    raise exception 'Esta conta está bloqueada.';
  end if;
  insert into public.personais (user_id, nome) values (auth.uid(), trim(nome)) on conflict (user_id) do nothing;
  if convite.vira_dono then insert into public.donos (user_id) values (auth.uid()) on conflict (user_id) do nothing; end if;
  update public.convites_personal c set usado_em = now(), usado_por = auth.uid() where c.id = convite.id;
end $$;

-- Lista para o dono: nome, e-mail e situação do personal. Nada de alunos.
create function public.listar_personals() returns table (user_id uuid, nome text, email text, bloqueado boolean, criado_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.nome, u.email::text, p.bloqueado_em is not null, p.criado_em
  from public.personais p join auth.users u on u.id = p.user_id where privado.sou_dono() order by p.criado_em
$$;

create function public.bloquear_personal(quem uuid, bloquear boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not privado.sou_dono() then raise exception 'Só o dono pode bloquear.'; end if;
  if quem = auth.uid() then raise exception 'Você não pode bloquear a própria conta.'; end if;
  update public.personais p set bloqueado_em = case when bloquear then now() end where p.user_id = quem;
  if not found then raise exception 'Personal não encontrado.'; end if;
end $$;

revoke all on function public.ver_convite(text), public.minha_marca(), public.convidar_personal(), public.convite_personal_vale(text),
  public.aceitar_convite_personal(text, text), public.listar_personals(), public.bloquear_personal(uuid, boolean) from public, anon, authenticated;
grant execute on function public.ver_convite(text), public.convite_personal_vale(text) to anon, authenticated;
grant execute on function public.minha_marca(), public.convidar_personal(), public.aceitar_convite_personal(text, text),
  public.listar_personals(), public.bloquear_personal(uuid, boolean) to authenticated;

commit;
