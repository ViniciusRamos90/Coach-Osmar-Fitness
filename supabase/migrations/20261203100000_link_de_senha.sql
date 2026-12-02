-- NOVA SENHA POR LINK — o personal gera para o aluno dele; o dono gera para um personal.
-- O link vale 24 horas e uma única vez. Trocar a senha desconecta a conta de todos os aparelhos.
begin;

create extension if not exists pgcrypto with schema extensions;

create table public.links_senha (
  id uuid primary key default gen_random_uuid(),
  codigo_hash bytea not null unique, -- só a "impressão digital" do código
  user_id uuid not null references auth.users(id) on delete cascade,
  para_aluno boolean not null,
  expira_em timestamptz not null default now() + interval '24 hours',
  usado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index links_senha_user on public.links_senha (user_id);
alter table public.links_senha enable row level security; -- sem nenhuma regra: ninguém lê pelo app
revoke all on public.links_senha from anon, authenticated;
grant all on public.links_senha to service_role;

create function privado.novo_link_senha(quem uuid, aluno boolean) returns text language plpgsql security definer set search_path = '' as $$
declare codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from public.links_senha where user_id = quem and usado_em is null;
  insert into public.links_senha (codigo_hash, user_id, para_aluno) values (sha256(convert_to(codigo, 'UTF8')), quem, aluno);
  return codigo;
end $$;

-- Saída de emergência do dono: só funciona no SQL Editor.
create function privado.link_de_senha(email_da_conta text, endereco text) returns text language plpgsql security definer set search_path = '' as $$
declare quem uuid;
begin
  select id into quem from auth.users where email = lower(trim(email_da_conta));
  if quem is null then raise exception 'Não existe conta com esse e-mail.'; end if;
  return rtrim(endereco, '/') || '/nova-senha#' || privado.novo_link_senha(quem, false);
end $$;

revoke all on function privado.novo_link_senha(uuid, boolean), privado.link_de_senha(text, text) from public, anon, authenticated;

-- Conta que também é de personal ou de dono fica de fora: um personal não pode tomar a conta de outro.
create function public.link_senha_aluno(aluno uuid) returns text language plpgsql security definer set search_path = '' as $$
declare quem uuid;
begin
  if not privado.aluno_meu(aluno) then raise exception 'Só o personal deste aluno pode gerar o link.'; end if;
  select a.user_id into quem from public.alunos a where a.id = aluno;
  if quem is null then raise exception 'Este aluno ainda não fez o cadastro.'; end if;
  if exists (select 1 from public.personais p where p.user_id = quem) or exists (select 1 from public.donos d where d.user_id = quem) then
    raise exception 'Esta conta também é de um personal. Fale com o dono do app.';
  end if;
  return privado.novo_link_senha(quem, true);
end $$;

create function public.link_senha_personal(quem uuid) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not privado.sou_dono() then raise exception 'Só o dono pode gerar o link.'; end if;
  if not exists (select 1 from public.personais p where p.user_id = quem) or exists (select 1 from public.donos d where d.user_id = quem) then
    raise exception 'Não dá para gerar o link desta conta.';
  end if;
  return privado.novo_link_senha(quem, false);
end $$;

create function public.redefinir_senha(codigo text, senha text) returns void language plpgsql security definer set search_path = '' as $$
declare achado public.links_senha;
begin
  if length(coalesce(senha, '')) < 8 or octet_length(senha) > 72 then raise exception 'Use de 8 a 72 caracteres.'; end if;
  select l.* into achado from public.links_senha l where l.codigo_hash = sha256(convert_to(codigo, 'UTF8')) for update;
  if not found or achado.usado_em is not null or achado.expira_em <= now() or (achado.para_aluno and (
    exists (select 1 from public.personais p where p.user_id = achado.user_id) or exists (select 1 from public.donos d where d.user_id = achado.user_id))) then
    raise exception 'Link inválido ou vencido. Peça um novo.';
  end if;
  update auth.users set encrypted_password = extensions.crypt(senha, extensions.gen_salt('bf', 10)), updated_at = now() where id = achado.user_id;
  delete from auth.sessions where user_id = achado.user_id;
  update public.links_senha l set usado_em = now() where l.id = achado.id;
end $$;

revoke all on function public.link_senha_aluno(uuid), public.link_senha_personal(uuid), public.redefinir_senha(text, text) from public, anon, authenticated;
grant execute on function public.redefinir_senha(text, text) to anon, authenticated;
grant execute on function public.link_senha_aluno(uuid), public.link_senha_personal(uuid) to authenticated;

commit;
