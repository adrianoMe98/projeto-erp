begin;

create type public.destino_cgnat as enum ('routeros6', 'routeros7', 'iptables', 'nftables');

create function private.cgnat_hosts(rede cidr)
returns bigint language sql immutable strict set search_path = '' as $$
  select case when family(rede) = 4
    then (1::bigint << (32 - masklen(rede))) - case when masklen(rede) <= 30 then 2 else 0 end
    else 0 end;
$$;
revoke all on function private.cgnat_hosts(cidr) from public, anon;
grant execute on function private.cgnat_hosts(cidr) to authenticated, service_role;

create table public.cgnat_planos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  nome text not null check (length(btrim(nome)) between 1 and 120),
  rede_privada cidr not null constraint cgnat_rede_compartilhada
    check (rede_privada <<= '100.64.0.0/10'::cidr),
  rede_publica cidr not null constraint cgnat_saida_ipv4 check (family(rede_publica) = 4),
  porta_inicial integer not null default 1024 check (porta_inicial between 1 and 65535),
  porta_final integer not null default 65535 check (porta_final between 1 and 65535),
  portas_por_assinante integer not null default 512 check (portas_por_assinante between 64 and 64512),
  limite_assinantes integer check (limite_assinantes between 1 and 4096),
  interface_saida text not null default 'WAN'
    constraint cgnat_interface_valida check (interface_saida ~ '^[A-Za-z0-9_.:+-]{1,32}$'),
  incluir_icmp boolean not null default true,
  ativo boolean not null default true,
  observacoes text not null default '' check (length(observacoes) <= 4000),
  assinantes bigint generated always as (
    coalesce(limite_assinantes::bigint, private.cgnat_hosts(rede_privada))
  ) stored,
  capacidade bigint generated always as (
    private.cgnat_hosts(rede_publica) * ((porta_final::bigint - porta_inicial + 1) / greatest(portas_por_assinante, 1))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, cliente_id),
  unique (cliente_id, nome),
  constraint cgnat_redes_distintas check (not (rede_privada && rede_publica)),
  constraint cgnat_faixa_ordenada check (porta_final >= porta_inicial),
  constraint cgnat_assinantes_validos check (assinantes between 1 and 4096 and assinantes <= private.cgnat_hosts(rede_privada)),
  constraint cgnat_capacidade_suficiente check (assinantes <= capacidade)
);

create table public.cgnat_geracoes (
  id uuid primary key default gen_random_uuid(),
  plano_id uuid not null,
  cliente_id uuid not null,
  plano_nome text not null,
  cliente_nome text not null,
  destino public.destino_cgnat not null,
  disponivel_cliente boolean not null default false,
  formato smallint not null default 1 check (formato > 0),
  dados jsonb not null,
  mapeamentos jsonb not null check (jsonb_array_length(mapeamentos) between 1 and 4096),
  criado_por uuid references public.perfis(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (plano_id, cliente_id) references public.cgnat_planos(id, cliente_id) on delete restrict
);

create index cgnat_planos_ordem_idx on public.cgnat_planos(nome, id);
create index cgnat_geracoes_plano_idx on public.cgnat_geracoes(plano_id, created_at desc, id);
create index cgnat_geracoes_portal_idx on public.cgnat_geracoes(cliente_id, created_at desc, id) where disponivel_cliente;

create trigger cgnat_planos_atualizados before update on public.cgnat_planos
for each row execute function private.atualizar_timestamp();

alter table public.cgnat_planos enable row level security;
alter table public.cgnat_geracoes enable row level security;
revoke all on public.cgnat_planos, public.cgnat_geracoes from anon, authenticated;
grant select on public.cgnat_planos, public.cgnat_geracoes to authenticated;
grant insert (cliente_id, nome, rede_privada, rede_publica, porta_inicial, porta_final,
  portas_por_assinante, limite_assinantes, interface_saida, incluir_icmp, ativo, observacoes)
  on public.cgnat_planos to authenticated;
grant update (nome, rede_privada, rede_publica, porta_inicial, porta_final,
  portas_por_assinante, limite_assinantes, interface_saida, incluir_icmp, ativo, observacoes)
  on public.cgnat_planos to authenticated;
grant update (disponivel_cliente) on public.cgnat_geracoes to authenticated;

create policy cgnat_planos_equipe on public.cgnat_planos for all to authenticated
using ((select private.equipe_erp())) with check ((select private.equipe_erp()));

create policy cgnat_geracoes_leitura on public.cgnat_geracoes for select to authenticated
using ((select private.equipe_erp()) or (disponivel_cliente and cliente_id = (select private.cliente_erp())));
create policy cgnat_geracoes_compartilhamento on public.cgnat_geracoes for update to authenticated
using ((select private.equipe_erp())) with check ((select private.equipe_erp()));

-- Cada destino da solicitação recebe o mesmo retrato, mesmo com edições concorrentes.
create function public.cgnat_gerar(p_plano uuid, p_destinos public.destino_cgnat[], p_disponivel boolean default false)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare
  plano public.cgnat_planos%rowtype;
  nome_cliente text;
  portas integer;
  privada inet;
  publica inet;
  faixas jsonb;
  dados_plano jsonb;
  geracoes uuid[];
begin
  if not private.equipe_erp() then
    raise exception 'Operação restrita à equipe.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_destinos), 0) not between 1 and 4
    or (select count(distinct d) from unnest(p_destinos) d) <> cardinality(p_destinos) then
    raise exception 'Selecione de um a quatro destinos distintos.' using errcode = '22023';
  end if;

  select * into plano from public.cgnat_planos p where p.id = p_plano for share;
  if not found then
    raise exception 'Plano CGNAT indisponível.' using errcode = '22023';
  end if;
  select nome_fantasia into nome_cliente from public.clientes where id = plano.cliente_id;
  portas := (plano.porta_final - plano.porta_inicial + 1) / plano.portas_por_assinante;
  privada := plano.rede_privada::inet + case when masklen(plano.rede_privada) <= 30 then 1 else 0 end;
  publica := plano.rede_publica::inet + case when masklen(plano.rede_publica) <= 30 then 1 else 0 end;

  select jsonb_agg(jsonb_build_object(
    'ip_privado', host(privada + posicao),
    'ip_publico', host(publica + (posicao / portas)),
    'porta_inicial', inicio,
    'porta_final', inicio + plano.portas_por_assinante - 1
  ) order by posicao) into faixas
  from generate_series(0::bigint, plano.assinantes - 1) as posicao
  cross join lateral (select plano.porta_inicial + (posicao % portas) * plano.portas_por_assinante as inicio) as faixa;

  dados_plano := jsonb_build_object(
    'rede_privada', plano.rede_privada::text, 'rede_publica', plano.rede_publica::text,
    'porta_inicial', plano.porta_inicial, 'porta_final', plano.porta_final,
    'portas_por_assinante', plano.portas_por_assinante, 'interface_saida', plano.interface_saida,
    'incluir_icmp', plano.incluir_icmp, 'assinantes', plano.assinantes
  );

  with criadas as (
    insert into public.cgnat_geracoes(
      plano_id, cliente_id, plano_nome, cliente_nome, destino, disponivel_cliente, dados, mapeamentos, criado_por
    )
    select plano.id, plano.cliente_id, plano.nome, nome_cliente, destino, p_disponivel is true,
      dados_plano, faixas, auth.uid()
    from unnest(p_destinos) as destino
    returning id
  ) select array_agg(id) into geracoes from criadas;
  return geracoes;
end;
$$;
revoke all on function public.cgnat_gerar(uuid, public.destino_cgnat[], boolean) from public, anon;
grant execute on function public.cgnat_gerar(uuid, public.destino_cgnat[], boolean) to authenticated;

commit;
