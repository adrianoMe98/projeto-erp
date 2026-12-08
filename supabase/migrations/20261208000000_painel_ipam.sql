begin;

alter table public.subredes add column criado_em timestamptz;

-- A divisão registra os prefixos e a data no bloco pai. Use esse histórico
-- para recuperar datas conhecidas, inclusive de blocos editados depois.
update public.subredes s
set criado_em = (
  select min(h.criado_em)
  from public.historico_ipam h
  where (h.acao = 'CREATE' and h.objeto_tipo = 'subrede' and h.objeto_id = s.id)
    or (h.acao = 'SPLIT' and h.subrede_id = s.rede_pai_id
      and h.detalhes->'prefixos' ? s.prefixo::text)
);
alter table public.subredes alter column criado_em set default now();

create function public.ipam_painel_listar(
  p_busca text default '', p_cliente uuid default null, p_secao uuid default null,
  p_vrf uuid default null, p_vrf_padrao boolean default false, p_familia integer default null,
  p_status public.status_subrede default null, p_uso text default null, p_mapeavel boolean default false,
  p_inicio integer default 0, p_tamanho integer default 25
)
returns table (
  id uuid, cliente_id uuid, cliente text, secao text, vrf text, prefixo cidr,
  descricao text, status public.status_subrede, nivel integer, pai uuid, vlan integer,
  utilizaveis text, ocupados text, livres text, lacuna text, total_linhas bigint
)
language sql stable set search_path = '' as $$
  with linhas as (
    select l.*, s.rede_pai_id, s.vlan_id, s as rede
    from public.ipam_listar(p_busca, p_cliente, p_secao, p_vrf, p_vrf_padrao, p_familia, p_status)
      with ordinality l(id, cliente_id, cliente, secao, vrf, prefixo, descricao, status, nivel, ord)
    join public.subredes s on s.id = l.id
    where (
      not p_mapeavel or (family(l.prefixo) = 4 and masklen(l.prefixo) >= 22)
        or (family(l.prefixo) = 6 and masklen(l.prefixo) >= 118)
    ) and (
      p_uso is null
      or (p_uso = 'ptp' and family(l.prefixo) = 4 and masklen(l.prefixo) in (30, 31))
      or (p_uso = 'ocupados' and exists (select 1 from public.ipam_utilizacao(l.id) u where u.ocupados::numeric > 0))
      or (p_uso = 'livres' and l.status <> 'D'
        and exists (select 1 from public.ipam_utilizacao(l.id) u where u.livres::numeric > 0))
    )
  ), pagina as (
    select l.*, count(*) over () as total_linhas
    from linhas l
    order by case when p_mapeavel and family(l.prefixo) = 4 and masklen(l.prefixo) = 24 then 0 else 1 end, l.ord
    offset greatest(0, p_inicio) limit least(greatest(1, p_tamanho), 100)
  )
  select p.id, p.cliente_id, p.cliente, p.secao, p.vrf, p.prefixo, p.descricao,
    p.status, p.nivel, p.rede_pai_id, v.numero, u.utilizaveis, u.ocupados, u.livres,
    case when p.status <> 'D' and exists (select 1 from public.subredes f where f.rede_pai_id = p.id) then
      coalesce(
        (private.ipam_prefixos(p.rede, greatest(masklen(p.prefixo) + 1, case family(p.prefixo) when 4 then 30 else 64 end), 1))[1],
        (private.ipam_prefixos(p.rede, case family(p.prefixo) when 4 then 32 else 128 end, 1))[1]
      )::text end,
    p.total_linhas
  from pagina p join lateral public.ipam_utilizacao(p.id) u on true
  left join public.vlans v on v.id = p.vlan_id
  order by case when p_mapeavel and family(p.prefixo) = 4 and masklen(p.prefixo) = 24 then 0 else 1 end, p.ord;
$$;

create function public.ipam_painel_metricas(
  p_busca text default '', p_cliente uuid default null, p_secao uuid default null,
  p_vrf uuid default null, p_vrf_padrao boolean default false, p_familia integer default null
)
returns table (ativos integer, serie integer[], ptp integer, total_v4 text, ocupados_v4 text,
  total_v6 text, ocupados_v6 text)
language sql stable set search_path = '' as $$
  with mes as (
    select date_trunc('month', timezone('America/Fortaleza', now()))::date as inicio,
      timezone('America/Fortaleza', now())::date as hoje
  ), blocos as materialized (
    select s.id, s.status, s.prefixo, s.rede_pai_id, s.cliente_id, s.vrf_id,
      timezone('America/Fortaleza', s.criado_em)::date as data
    from public.ipam_listar(p_busca, p_cliente, p_secao, p_vrf, p_vrf_padrao, p_familia) l
    join public.subredes s on s.id = l.id
  ), capacidade as (
    select family(b.prefixo) as familia, sum(u.utilizaveis::numeric) as total,
      sum(u.ocupados::numeric) as ocupados
    from blocos b
    join lateral public.ipam_utilizacao(b.id) u on true
    where b.status <> 'D' and (
      b.rede_pai_id is null or not exists (
        select 1 from blocos ancestral
        where ancestral.status <> 'D' and ancestral.prefixo >> b.prefixo
          and ancestral.cliente_id = b.cliente_id and ancestral.vrf_id is not distinct from b.vrf_id
      )
    )
    group by family(b.prefixo)
  ), dias as (
    select dia::date as data from mes, generate_series(mes.inicio::timestamp, mes.hoje::timestamp, '1 day') dia
  ), crescimento as (
    select count(b.id)::integer as novos
    from dias d left join blocos b on b.data = d.data and b.status = 'A'
    group by d.data order by d.data
  )
  select (select count(*)::integer from blocos where status = 'A'),
    array(select novos from crescimento),
    (select count(*)::integer from blocos where family(prefixo) = 4 and masklen(prefixo) in (30, 31)),
    coalesce((select total from capacidade where familia = 4), 0)::text,
    coalesce((select ocupados from capacidade where familia = 4), 0)::text,
    coalesce((select total from capacidade where familia = 6), 0)::text,
    coalesce((select ocupados from capacidade where familia = 6), 0)::text;
$$;

create function public.ipam_criar_bloco(p_dados jsonb, p_fatiar boolean default false)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  prefixo inet;
  bloco uuid;
begin
  perform private.ipam_exigir_equipe();
  if p_fatiar then
    prefixo := (p_dados->>'prefixo')::inet;
    if family(prefixo) <> 4 or masklen(prefixo) not between 16 and 23 then
      raise exception 'O fatiamento em /24 aceita blocos IPv4 de /16 a /23.' using errcode = '22023';
    end if;
    p_dados := jsonb_set(p_dados, '{status}', '"C"');
  end if;
  bloco := public.ipam_salvar_subrede(p_dados);
  if p_fatiar then
    perform public.ipam_subdividir(bloco, 24, 1 << (24 - masklen(prefixo)));
  end if;
  return bloco;
end;
$$;

create function public.ipam_arquivar(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cliente uuid;
  prefixo cidr;
begin
  perform private.ipam_exigir_equipe();
  select s.cliente_id into cliente from public.subredes s where s.id = p_id;
  if not found then
    raise exception 'Bloco não localizado.' using errcode = '22023';
  end if;
  perform private.ipam_travar(cliente);
  update public.subredes s set status = 'D' where s.id = p_id and s.status <> 'D'
    returning s.prefixo into prefixo;
  if found then
    insert into public.historico_ipam(cliente_id, subrede_id, usuario_id, acao, objeto_tipo, objeto_id, resumo, detalhes)
    values (cliente, p_id, auth.uid(), 'UPDATE', 'subrede', p_id, 'Bloco desativado',
      jsonb_build_object('prefixo', prefixo, 'status', 'D'));
  end if;
end;
$$;

revoke all on function
  public.ipam_painel_listar(text, uuid, uuid, uuid, boolean, integer, public.status_subrede, text, boolean, integer, integer),
  public.ipam_painel_metricas(text, uuid, uuid, uuid, boolean, integer),
  public.ipam_criar_bloco(jsonb, boolean), public.ipam_arquivar(uuid) from public, anon;
grant execute on function
  public.ipam_painel_listar(text, uuid, uuid, uuid, boolean, integer, public.status_subrede, text, boolean, integer, integer),
  public.ipam_painel_metricas(text, uuid, uuid, uuid, boolean, integer),
  public.ipam_criar_bloco(jsonb, boolean), public.ipam_arquivar(uuid) to authenticated;

commit;
