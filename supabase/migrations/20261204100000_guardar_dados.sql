-- GUARDAR OS DADOS — funções que o app usa para salvar e ler treinos, histórico e medidas.
-- Nenhuma delas passa por cima das regras de acesso: cada um só salva e lê o que já podia.
begin;

create function public.salvar_aluno(d jsonb) returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.alunos (id, nome, telefone, objetivo, convidado_em)
  values ((d->>'id')::uuid, d->>'nome', d->>'telefone', d->>'objetivo', (d->>'convidado_em')::timestamptz)
  on conflict (id) do update set nome = excluded.nome, telefone = excluded.telefone, objetivo = excluded.objetivo, convidado_em = excluded.convidado_em;
  if coalesce(d->>'notas', '') <> '' then
    insert into public.notas_alunos (aluno_id, texto) values ((d->>'id')::uuid, d->>'notas')
    on conflict (aluno_id) do update set texto = excluded.texto;
  else
    delete from public.notas_alunos where aluno_id = (d->>'id')::uuid;
  end if;
end $$;

-- Salva o treino inteiro de uma vez. Mantém os códigos dos treinos A, B, C para o histórico não se perder.
create function public.salvar_plano(d jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare p uuid := (d->>'id')::uuid; a uuid := (d->>'aluno_id')::uuid;
begin
  if d->>'situacao' = 'active' and a is not null then
    update public.planos set situacao = 'draft' where aluno_id = a and situacao = 'active' and id <> p;
  end if;
  insert into public.planos (id, aluno_id, nome, situacao, ordem, criado_em)
  values (p, a, d->>'nome', d->>'situacao', (d->>'ordem')::int, (d->>'criado_em')::timestamptz)
  on conflict (id) do update set aluno_id = excluded.aluno_id, nome = excluded.nome, situacao = excluded.situacao, ordem = excluded.ordem;

  delete from public.sessoes_plano s where s.plano_id = p
    and not exists (select 1 from jsonb_array_elements(d->'sessoes') x where (x->>'id')::uuid = s.id);
  insert into public.sessoes_plano (id, plano_id, nome, ordem, dias_semana, padroes, descanso_entre_exercicios)
  select (x->>'id')::uuid, p, x->>'nome', n::int - 1,
    array(select v::smallint from jsonb_array_elements_text(coalesce(x->'dias', '[]'::jsonb)) v), nullif(x->'padroes', 'null'::jsonb), (x->>'entre')::int
  from jsonb_array_elements(d->'sessoes') with ordinality as t(x, n)
  on conflict (id) do update set nome = excluded.nome, ordem = excluded.ordem, dias_semana = excluded.dias_semana,
    padroes = excluded.padroes, descanso_entre_exercicios = excluded.descanso_entre_exercicios
    where sessoes_plano.plano_id = p;

  delete from public.exercicios_plano e using public.sessoes_plano s where s.plano_id = p and e.sessao_id = s.id;
  insert into public.exercicios_plano (id, sessao_id, exercicio_id, ordem, series, rep_min, rep_max, descanso_segundos, observacao)
  select (e->>'id')::uuid, (x->>'id')::uuid, e->>'exercicio', (e->>'ordem')::int, (e->>'series')::int,
    least((e->>'min')::int, (e->>'max')::int), greatest((e->>'min')::int, (e->>'max')::int), (e->>'descanso')::int, e->>'obs'
  from jsonb_array_elements(d->'sessoes') x, jsonb_array_elements(x->'exercicios') e;
end $$;

create function public.salvar_treino(d jsonb) returns void language plpgsql security invoker set search_path = '' as $$
declare t uuid := (d->>'id')::uuid;
begin
  insert into public.treinos_feitos (id, aluno_id, plano_id, sessao_id, nome, situacao, plano_do_dia, inicio, fim)
  values (t, privado.meu_aluno(),
    (select id from public.planos where id = (d->>'plano_id')::uuid),
    (select id from public.sessoes_plano where id = (d->>'sessao_id')::uuid),
    d->>'nome', d->>'situacao', d->'plano_do_dia', (d->>'inicio')::timestamptz, (d->>'fim')::timestamptz)
  on conflict (id) do update set nome = excluded.nome, situacao = excluded.situacao, plano_do_dia = excluded.plano_do_dia,
    inicio = excluded.inicio, fim = excluded.fim;
  delete from public.series_feitas where treino_id = t;
  insert into public.series_feitas (id, treino_id, exercicio_id, numero, repeticoes, carga, unidade, situacao, criado_em)
  select (s->>'id')::uuid, t, s->>'exercicio', (s->>'numero')::int, (s->>'reps')::int, (s->>'carga')::numeric, s->>'unidade', s->>'situacao', (s->>'criado_em')::timestamptz
  from jsonb_array_elements(d->'series') s;
end $$;

create function public.salvar_atividade(d jsonb) returns void language sql security invoker set search_path = '' as $$
  insert into public.atividades (id, aluno_id, nome, data, hora_inicio, duracao_minutos, grupos, exercicios, calorias, situacao, observacao)
  values ((d->>'id')::uuid, privado.meu_aluno(), d->>'nome', (d->>'data')::date, (d->>'hora')::time, (d->>'duracao')::numeric::int,
    array(select jsonb_array_elements_text(d->'grupos')), d->'exercicios', (d->>'calorias')::numeric::int, d->>'situacao', d->>'obs')
  on conflict (id) do update set nome = excluded.nome, data = excluded.data, hora_inicio = excluded.hora_inicio, duracao_minutos = excluded.duracao_minutos,
    grupos = excluded.grupos, exercicios = excluded.exercicios, calorias = excluded.calorias, situacao = excluded.situacao, observacao = excluded.observacao
$$;

create function public.salvar_medida(d jsonb) returns void language sql security invoker set search_path = '' as $$
  insert into public.medidas (id, aluno_id, data, peso_kg, cintura_cm, abdomen_cm, peito_cm, quadril_cm, braco_cm, coxa_cm, observacao)
  values ((d->>'id')::uuid, privado.meu_aluno(), (d->>'data')::date, (d->>'peso')::numeric, (d->>'cintura')::numeric, (d->>'abdomen')::numeric,
    (d->>'peito')::numeric, (d->>'quadril')::numeric, (d->>'braco')::numeric, (d->>'coxa')::numeric, d->>'obs')
  on conflict (id) do update set data = excluded.data, peso_kg = excluded.peso_kg, cintura_cm = excluded.cintura_cm, abdomen_cm = excluded.abdomen_cm,
    peito_cm = excluded.peito_cm, quadril_cm = excluded.quadril_cm, braco_cm = excluded.braco_cm, coxa_cm = excluded.coxa_cm, observacao = excluded.observacao
$$;

-- Tudo o que o aparelho precisa, numa leitura só. O filtro de quem vê o quê vem das regras de acesso.
create function public.meus_planos() returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'aluno_id', p.aluno_id, 'nome', p.nome, 'situacao', p.situacao, 'ordem', p.ordem,
    'criado_em', p.criado_em, 'atualizado_em', p.atualizado_em, 'sessoes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'dias', to_jsonb(s.dias_semana), 'padroes', s.padroes,
        'entre', s.descanso_entre_exercicios, 'exercicios', (
          select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'exercicio', e.exercicio_id, 'ordem', e.ordem, 'series', e.series,
            'min', e.rep_min, 'max', e.rep_max, 'descanso', e.descanso_segundos, 'obs', e.observacao) order by e.ordem), '[]'::jsonb)
          from public.exercicios_plano e where e.sessao_id = s.id)) order by s.ordem), '[]'::jsonb)
      from public.sessoes_plano s where s.plano_id = p.id))), '[]'::jsonb)
  from public.planos p
$$;

create function public.dados_do_personal() returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'alunos', (select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('notas', n.texto)), '[]'::jsonb)
      from public.alunos a left join public.notas_alunos n on n.aluno_id = a.id where a.personal_id = auth.uid()),
    'planos', (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(public.meus_planos()) x
      where exists (select 1 from public.planos p where p.id = (x->>'id')::uuid and p.personal_id = auth.uid())),
    'favoritos', (select coalesce(jsonb_agg(exercicio_id), '[]'::jsonb) from public.favoritos))
  where privado.sou_personal()
$$;

create function public.dados_do_aluno() returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'planos', (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(public.meus_planos()) x
      where (x->>'aluno_id')::uuid = privado.meu_aluno() and x->>'situacao' = 'active'),
    'treinos', (select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('series',
        (select coalesce(jsonb_agg(to_jsonb(s) order by s.criado_em), '[]'::jsonb) from public.series_feitas s where s.treino_id = t.id))), '[]'::jsonb)
      from public.treinos_feitos t where t.aluno_id = privado.meu_aluno()),
    'atividades', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.atividades x where x.aluno_id = privado.meu_aluno()),
    'medidas', (select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) from public.medidas m where m.aluno_id = privado.meu_aluno()),
    'favoritos', (select coalesce(jsonb_agg(exercicio_id), '[]'::jsonb) from public.favoritos))
  where privado.meu_aluno() is not null
$$;

create function public.favoritar(exercicio text, favorito boolean) returns void language plpgsql security invoker set search_path = '' as $$
begin
  if favorito then insert into public.favoritos (user_id, exercicio_id) values (auth.uid(), exercicio) on conflict do nothing;
  else delete from public.favoritos where user_id = auth.uid() and exercicio_id = exercicio; end if;
end $$;

revoke all on function public.salvar_aluno(jsonb), public.salvar_plano(jsonb), public.salvar_treino(jsonb), public.salvar_atividade(jsonb),
  public.salvar_medida(jsonb), public.meus_planos(), public.dados_do_personal(), public.dados_do_aluno(), public.favoritar(text, boolean) from public, anon, authenticated;
grant execute on function public.salvar_aluno(jsonb), public.salvar_plano(jsonb), public.salvar_treino(jsonb), public.salvar_atividade(jsonb),
  public.salvar_medida(jsonb), public.meus_planos(), public.dados_do_personal(), public.dados_do_aluno(), public.favoritar(text, boolean) to authenticated;

commit;
