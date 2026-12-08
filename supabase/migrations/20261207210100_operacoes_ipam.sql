begin;

-- Numeric conserva os 128 bits de IPv6. A subtração nativa entre dois inet
-- tem retorno bigint, que é adequado apenas para intervalos menores.
create function private.ipam_numero(p_ip inet) returns numeric
language plpgsql immutable strict set search_path = '' as $$
declare
  bytes bytea := inet_send(p_ip);
  valor numeric := 0;
begin
  for posicao in 4..length(bytes) - 1 loop
    valor := valor * 256 + get_byte(bytes, posicao);
  end loop;
  return valor;
end;
$$;

create function private.ipam_ip(p_valor numeric, p_familia integer) returns inet
language plpgsql immutable strict set search_path = '' as $$
declare
  valor numeric := p_valor;
  base integer := case p_familia when 4 then 256 else 65536 end;
  quantidade integer := case p_familia when 4 then 4 else 8 end;
  partes text[] := '{}';
  parte integer;
begin
  for posicao in 1..quantidade loop
    parte := mod(valor, base)::integer;
    partes := array_prepend(case p_familia when 4 then parte::text else to_hex(parte) end, partes);
    valor := div(valor, base);
  end loop;
  return array_to_string(partes, case p_familia when 4 then '.' else ':' end)::inet;
end;
$$;

create function private.ipam_faixa(p_bloco cidr) returns numrange
language sql immutable strict set search_path = '' as $$
  select numrange(private.ipam_numero(p_bloco), private.ipam_numero(broadcast(p_bloco)) + 1, '[)');
$$;

create function private.ipam_livres(p_rede public.subredes, p_limites numrange) returns nummultirange
language sql stable set search_path = '' as $$
  select nummultirange(p_limites) - coalesce(range_agg(reservas.faixa), '{}'::nummultirange)
  from (
    select private.ipam_faixa(s.prefixo) as faixa from public.subredes s where s.rede_pai_id = p_rede.id
    union all
    select numrange(ip.valor, ip.valor + 1, '[)')
    from public.enderecos_ip e cross join lateral (select private.ipam_numero(e.endereco) valor) ip
    where e.subrede_id = p_rede.id
  ) reservas;
$$;

create function private.ipam_prefixos(p_rede public.subredes, p_mascara integer, p_quantidade integer) returns cidr[]
language plpgsql stable set search_path = '' as $$
declare
  familia integer := family(p_rede.prefixo);
  bits integer := case familia when 4 then 32 else 128 end;
  trecho numrange;
  passo numeric;
  inicio numeric;
  prefixos cidr[] := '{}';
begin
  if p_mascara is null or p_mascara <= masklen(p_rede.prefixo) or p_mascara > bits then
    raise exception 'Escolha um prefixo mais específico que o bloco pai.' using errcode = '22023';
  end if;
  if p_quantidade is null or p_quantidade not between 1 and 256 then
    raise exception 'Solicite de 1 a 256 blocos por operação.' using errcode = '22023';
  end if;
  passo := power(2::numeric, bits - p_mascara);
  for trecho in select unnest(private.ipam_livres(p_rede, private.ipam_faixa(p_rede.prefixo))) loop
    -- Alinha ao tamanho do prefixo com aritmética inteira, sem arredondar a divisão.
    inicio := lower(trecho) + mod(passo - mod(lower(trecho), passo), passo);
    while inicio + passo <= upper(trecho) and cardinality(prefixos) < p_quantidade loop
      prefixos := array_append(prefixos, network(set_masklen(private.ipam_ip(inicio, familia), p_mascara)));
      inicio := inicio + passo;
    end loop;
    exit when cardinality(prefixos) = p_quantidade;
  end loop;
  return prefixos;
end;
$$;

create function public.ipam_previa(p_id uuid, p_mascara integer, p_quantidade integer) returns cidr[]
language plpgsql stable set search_path = '' as $$
declare
  rede public.subredes;
begin
  perform private.ipam_exigir_equipe();
  select * into rede from public.subredes where id = p_id;
  if not found then raise exception 'Bloco não localizado.' using errcode = '22023'; end if;
  return private.ipam_prefixos(rede, p_mascara, p_quantidade);
end;
$$;

create function public.ipam_subdividir(
  p_id uuid, p_mascara integer, p_quantidade integer, p_descricao text default ''
) returns cidr[]
language plpgsql security definer set search_path = '' as $$
declare
  rede public.subredes;
  prefixos cidr[];
begin
  perform private.ipam_exigir_equipe();
  select * into rede from public.subredes where id = p_id;
  if not found then raise exception 'Bloco não localizado.' using errcode = '22023'; end if;
  perform private.ipam_travar(rede.cliente_id);
  select * into rede from public.subredes where id = p_id;
  if not found then raise exception 'Bloco não localizado.' using errcode = '22023'; end if;
  prefixos := private.ipam_prefixos(rede, p_mascara, p_quantidade);
  if cardinality(prefixos) <> p_quantidade then
    raise exception 'Há espaço para apenas % bloco(s) /%.', cardinality(prefixos), p_mascara using errcode = '22023';
  end if;

  insert into public.subredes(cliente_id, secao_id, vrf_id, rede_pai_id, prefixo, descricao,
    vlan_id, equipamento_id, interface, localizacao)
  select rede.cliente_id, rede.secao_id, rede.vrf_id, rede.id, prefixo,
    coalesce(nullif(btrim(p_descricao), ''), 'Sub-bloco de ' || rede.prefixo::text),
    rede.vlan_id, rede.equipamento_id, rede.interface, rede.localizacao
  from unnest(prefixos) prefixo;
  insert into public.historico_ipam(cliente_id, subrede_id, usuario_id, acao, objeto_tipo, objeto_id, resumo, detalhes)
  values (rede.cliente_id, rede.id, auth.uid(), 'SPLIT', 'subrede', rede.id,
    format('%s dividido em %s bloco(s) /%s', rede.prefixo, p_quantidade, p_mascara),
    jsonb_build_object('prefixos', prefixos));
  return prefixos;
end;
$$;

create function public.ipam_utilizacao(p_id uuid)
returns table (total text, utilizaveis text, em_uso integer, ocupados text, livres text, proximo_ip text)
language plpgsql stable set search_path = '' as $$
declare
  rede public.subredes;
  faixa numrange;
  faixa_util numrange;
  quantidade_livre numeric;
  primeiro numeric;
  quantidade_util numeric;
begin
  select * into rede from public.subredes where id = p_id;
  if not found then return; end if;
  faixa := private.ipam_faixa(rede.prefixo);
  faixa_util := case when family(rede.prefixo) = 4 and masklen(rede.prefixo) <= 30
    then numrange(lower(faixa) + 1, upper(faixa) - 1, '[)') else faixa end;
  quantidade_util := upper(faixa_util) - lower(faixa_util);
  select coalesce(sum(upper(t) - lower(t)), 0), min(lower(t)) into quantidade_livre, primeiro
  from unnest(private.ipam_livres(rede, faixa_util)) t;
  return query select (upper(faixa) - lower(faixa))::text, quantidade_util::text,
    (select count(*)::integer from public.enderecos_ip e where e.subrede_id = p_id and e.status <> 'D'),
    (quantidade_util - quantidade_livre)::text, quantidade_livre::text,
    host(private.ipam_ip(primeiro, family(rede.prefixo)));
end;
$$;

create function public.ipam_mapa(p_id uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  rede public.subredes;
  faixa numrange;
  mapa jsonb;
begin
  select * into rede from public.subredes where id = p_id;
  if not found then return '[]'; end if;
  faixa := private.ipam_faixa(rede.prefixo);
  if upper(faixa) - lower(faixa) > 1024 then return '[]'; end if;

  with pontos as (
    select posicao, private.ipam_ip(lower(faixa) + posicao, family(rede.prefixo)) endereco
    from generate_series(0, (upper(faixa) - lower(faixa))::integer - 1) posicao
  )
  select jsonb_agg(jsonb_build_object(
    'endereco', host(p.endereco),
    'estado', case
      when e.id is not null then e.status::text
      when filha.prefixo is not null then 'S'
      when not private.ipam_host_valido(p.endereco, rede.prefixo) then 'X'
      else 'L' end,
    'rotulo', case
      when e.id is not null then coalesce(nullif(e.hostname, ''), nullif(e.descricao, ''),
        case e.status when 'A' then 'Ativo' when 'R' then 'Reservado' else 'Desativado' end)
      when filha.prefixo is not null then 'Sub-rede ' || filha.prefixo::text
      when not private.ipam_host_valido(p.endereco, rede.prefixo) then
        case when p.posicao = 0 then 'Rede' else 'Broadcast' end
      else 'Disponível' end
  ) order by p.posicao) into mapa
  from pontos p
  left join public.enderecos_ip e on e.subrede_id = p_id and e.endereco = p.endereco
  left join lateral (
    select s.prefixo from public.subredes s
    where s.cliente_id = rede.cliente_id and s.vrf_id is not distinct from rede.vrf_id
      and s.prefixo << rede.prefixo and p.endereco <<= s.prefixo
    order by masklen(s.prefixo) desc limit 1
  ) filha on true;
  return mapa;
end;
$$;

create function public.ipam_listar(
  p_busca text default '', p_cliente uuid default null, p_secao uuid default null,
  p_vrf uuid default null, p_vrf_padrao boolean default false, p_familia integer default null,
  p_status public.status_subrede default null
)
returns table (
  id uuid, cliente_id uuid, cliente text, secao text, vrf text, prefixo cidr,
  descricao text, status public.status_subrede, nivel integer
)
language sql stable set search_path = '' as $$
  with recursive arvore as (
    select s.id, 0 nivel from public.subredes s
    where s.rede_pai_id is null and (p_cliente is null or s.cliente_id = p_cliente)
    union all
    select s.id, a.nivel + 1 from public.subredes s join arvore a on s.rede_pai_id = a.id
  ),
  busca as (
    select lower(btrim(coalesce(p_busca, ''))) termo,
      case when pg_input_is_valid(btrim(p_busca), 'inet') then btrim(p_busca)::inet end ip
  )
  select s.id, s.cliente_id, c.nome_fantasia, sec.nome, v.nome, s.prefixo, s.descricao, s.status, a.nivel
  from arvore a join public.subredes s on s.id = a.id
  join public.clientes c on c.id = s.cliente_id
  left join public.secoes_ipam sec on sec.id = s.secao_id
  left join public.vrfs v on v.id = s.vrf_id
  left join public.vlans vl on vl.id = s.vlan_id
  left join public.equipamentos eq on eq.id = s.equipamento_id
  cross join busca b
  where (p_secao is null or s.secao_id = p_secao)
    and (p_vrf is null or s.vrf_id = p_vrf)
    and (not p_vrf_padrao or s.vrf_id is null)
    and (p_familia is null or family(s.prefixo) = p_familia)
    and (p_status is null or s.status = p_status)
    and (b.termo = '' or b.ip <<= s.prefixo
      or strpos(lower(concat_ws(' ', s.prefixo, s.descricao, s.localizacao, s.interface, vl.numero, vl.nome, eq.nome)), b.termo) > 0
      or exists (
        select 1 from public.enderecos_ip e where e.subrede_id = s.id
          and strpos(lower(concat_ws(' ', host(e.endereco), e.hostname, e.descricao)), b.termo) > 0
      ))
  order by c.nome_fantasia, c.id, sec.ordem nulls first, sec.nome nulls first, sec.id nulls first,
    v.nome nulls first, v.id nulls first, s.prefixo, s.id;
$$;

revoke all on function public.ipam_previa(uuid, integer, integer), public.ipam_subdividir(uuid, integer, integer, text),
  public.ipam_utilizacao(uuid), public.ipam_mapa(uuid),
  public.ipam_listar(text, uuid, uuid, uuid, boolean, integer, public.status_subrede) from public, anon;
grant execute on function public.ipam_previa(uuid, integer, integer), public.ipam_subdividir(uuid, integer, integer, text),
  public.ipam_utilizacao(uuid), public.ipam_mapa(uuid),
  public.ipam_listar(text, uuid, uuid, uuid, boolean, integer, public.status_subrede) to authenticated;

commit;
