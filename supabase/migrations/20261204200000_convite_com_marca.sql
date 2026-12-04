-- CONVITE COM A MARCA PRONTA — o dono pode deixar nome e logo do personal prontos no convite.
-- Quando o personal cria a conta, ela já vem com essa marca (ele pode mudar depois, em "Marca").
begin;

alter table public.convites_personal
  add column marca text check (length(marca) <= 60),
  add column logo text check (length(logo) <= 300000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$');

drop function public.convidar_personal();
create function public.convidar_personal(marca text default null, logo text default null) returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare codigo text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not privado.sou_dono() then raise exception 'Só o dono pode convidar um personal.'; end if;
  insert into public.convites_personal (codigo_hash, marca, logo)
  values (sha256(convert_to(codigo, 'UTF8')), nullif(trim(marca), ''), logo);
  return codigo;
end $$;

create or replace function public.aceitar_convite_personal(codigo text, nome text) returns void language plpgsql security definer set search_path = '' as $$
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
  insert into public.personais (user_id, nome, marca, logo) values (auth.uid(), trim(nome), convite.marca, convite.logo)
  on conflict (user_id) do nothing;
  if convite.vira_dono then insert into public.donos (user_id) values (auth.uid()) on conflict (user_id) do nothing; end if;
  update public.convites_personal c set usado_em = now(), usado_por = auth.uid() where c.id = convite.id;
end $$;

-- Boas-vindas do link: mostra a marca que vai entrar na conta.
create function public.ver_convite_personal(codigo text) returns table (marca text, logo text) language sql stable security definer set search_path = '' as $$
  select c.marca, c.logo from public.convites_personal c
  where c.codigo_hash = sha256(convert_to(codigo, 'UTF8')) and c.usado_em is null and c.expira_em > now()
$$;

revoke all on function public.convidar_personal(text, text), public.aceitar_convite_personal(text, text), public.ver_convite_personal(text) from public, anon, authenticated;
grant execute on function public.convidar_personal(text, text), public.aceitar_convite_personal(text, text) to authenticated;
grant execute on function public.ver_convite_personal(text) to anon, authenticated;

commit;
