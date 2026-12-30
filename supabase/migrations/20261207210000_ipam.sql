begin;

create type public.status_subrede as enum ('A', 'C', 'R', 'D');
create type public.status_endereco as enum ('A', 'R', 'D');

create table public.secoes_ipam (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  nome text not null check (length(btrim(nome)) between 1 and 100),
  descricao text not null default '' check (length(descricao) <= 250),
  ordem smallint not null default 0 check (ordem >= 0),
  unique (id, cliente_id),
  unique (cliente_id, nome)
);

create table public.vrfs (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  nome text not null check (length(btrim(nome)) between 1 and 100),
  route_distinguisher text not null default '' check (length(route_distinguisher) <= 50),
  descricao text not null default '' check (length(descricao) <= 250),
  unique (id, cliente_id),
  unique (cliente_id, nome)
);
create unique index vrfs_cliente_rd_idx
  on public.vrfs(cliente_id, route_distinguisher) where route_distinguisher <> '';

create table public.vlans (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  numero smallint not null check (numero between 1 and 4094),
  nome text not null check (length(btrim(nome)) between 1 and 100),
  equipamento_id uuid,
  interface text not null default '' check (length(interface) <= 100),
  unique (id, cliente_id),
  unique (cliente_id, numero),
  foreign key (equipamento_id, cliente_id) references public.equipamentos(id, cliente_id)
    on delete set null (equipamento_id)
);

create table public.subredes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  secao_id uuid,
  vrf_id uuid,
  rede_pai_id uuid,
  prefixo cidr not null,
  descricao text not null default '' check (length(descricao) <= 200),
  status public.status_subrede not null default 'A',
  gateway inet,
  vlan_id uuid,
  equipamento_id uuid,
  interface text not null default '' check (length(interface) <= 100),
  localizacao text not null default '' check (length(localizacao) <= 150),
  observacoes text not null default '',
  unique (id, cliente_id),
  unique nulls not distinct (cliente_id, vrf_id, prefixo),
  foreign key (secao_id, cliente_id) references public.secoes_ipam(id, cliente_id) on delete restrict,
  foreign key (vrf_id, cliente_id) references public.vrfs(id, cliente_id) on delete restrict,
  foreign key (rede_pai_id, cliente_id) references public.subredes(id, cliente_id) on delete restrict,
  foreign key (vlan_id, cliente_id) references public.vlans(id, cliente_id) on delete set null (vlan_id),
  foreign key (equipamento_id, cliente_id) references public.equipamentos(id, cliente_id)
    on delete set null (equipamento_id)
);
create index subredes_pai_idx on public.subredes(rede_pai_id);
create index subredes_prefixo_idx on public.subredes using gist (prefixo inet_ops);

create table public.enderecos_ip (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null,
  subrede_id uuid not null,
  endereco inet not null,
  hostname text not null default '' check (length(hostname) <= 253),
  descricao text not null default '' check (length(descricao) <= 200),
  status public.status_endereco not null default 'A',
  mac_address macaddr,
  responsavel text not null default '' check (length(responsavel) <= 150),
  observacoes text not null default '',
  unique (subrede_id, endereco),
  foreign key (subrede_id, cliente_id) references public.subredes(id, cliente_id) on delete restrict
);

create table public.historico_ipam (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null,
  subrede_id uuid not null,
  usuario_id uuid references auth.users(id) on delete set null,
  acao text not null check (acao in ('CREATE', 'UPDATE', 'SPLIT')),
  objeto_tipo text not null check (objeto_tipo in ('subrede', 'endereco')),
  objeto_id uuid not null,
  resumo text not null,
  detalhes jsonb not null default '{}',
  criado_em timestamptz not null default clock_timestamp(),
  foreign key (subrede_id, cliente_id) references public.subredes(id, cliente_id) on delete restrict
);
create index historico_ipam_subrede_idx on public.historico_ipam(subrede_id, criado_em desc);

do $$
declare
  tabela text;
begin
  foreach tabela in array array['secoes_ipam', 'vrfs', 'vlans', 'subredes', 'enderecos_ip', 'historico_ipam'] loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('revoke all on public.%I from anon, authenticated', tabela);
    execute format('grant select on public.%I to authenticated', tabela);
  end loop;

  foreach tabela in array array['equipamentos', 'secoes_ipam', 'vrfs', 'vlans', 'subredes', 'enderecos_ip'] loop
    execute format('create policy ipam_leitura on public.%I for select to authenticated
      using ((select private.equipe_erp()) or cliente_id = (select private.cliente_erp()))', tabela);
  end loop;

  foreach tabela in array array['secoes_ipam', 'vrfs', 'vlans'] loop
    execute format('create policy ipam_criacao on public.%I for insert to authenticated
      with check ((select private.equipe_erp()))', tabela);
    execute format('create policy ipam_edicao on public.%I for update to authenticated
      using ((select private.equipe_erp())) with check ((select private.equipe_erp()))', tabela);
  end loop;
end;
$$;
drop policy equipamentos_leitura_equipe on public.equipamentos;
create policy equipamentos_edicao_equipe on public.equipamentos for update to authenticated
using ((select private.equipe_erp())) with check ((select private.equipe_erp()));
create policy ipam_historico_leitura on public.historico_ipam for select to authenticated
using ((select private.equipe_erp()));

grant update (nome, tipo, ip_gerencia, ativo) on public.equipamentos to authenticated;
grant insert (cliente_id, nome, descricao, ordem), update (nome, descricao, ordem)
  on public.secoes_ipam to authenticated;
grant insert (cliente_id, nome, route_distinguisher, descricao), update (nome, route_distinguisher, descricao)
  on public.vrfs to authenticated;
grant insert (cliente_id, numero, nome, equipamento_id, interface), update (numero, nome, equipamento_id, interface)
  on public.vlans to authenticated;

create function private.ipam_exigir_equipe() returns void
language plpgsql stable set search_path = '' as $$
begin
  if (select private.equipe_erp()) is not true then
    raise exception 'Operação de IPAM restrita à equipe.' using errcode = '42501';
  end if;
end;
$$;

-- Uma transação por cliente valida a hierarquia e a disponibilidade de endereços.
-- A chave do cliente permanece disponível para as verificações de chave estrangeira.
create function private.ipam_travar(p_cliente uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.clientes where id = p_cliente for no key update;
  if not found then
    raise exception 'Cliente do IPAM não localizado.' using errcode = '23503';
  end if;
end;
$$;

create function private.ipam_host_valido(p_ip inet, p_bloco cidr) returns boolean
language sql immutable strict set search_path = '' as $$
  select masklen(p_ip) = case family(p_ip) when 4 then 32 else 128 end
    and p_ip <<= p_bloco
    and not (family(p_bloco) = 4 and masklen(p_bloco) <= 30
      and host(p_ip) in (host(p_bloco), host(broadcast(p_bloco))));
$$;

create function private.ipam_validar_subrede() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  pai public.subredes;
  ancestrais uuid[];
  conflito cidr;
begin
  if tg_op = 'UPDATE' and (new.id, new.cliente_id) is distinct from (old.id, old.cliente_id) then
    raise exception 'O ID e o cliente de um bloco são permanentes.' using errcode = '23514';
  end if;
  perform private.ipam_travar(new.cliente_id);

  if new.gateway is not null and not private.ipam_host_valido(new.gateway, new.prefixo) then
    raise exception 'O gateway deve ser um endereço utilizável dentro do bloco.' using errcode = '23514';
  end if;
  if new.rede_pai_id is not null then
    select * into pai from public.subredes where id = new.rede_pai_id and cliente_id = new.cliente_id;
    if not found then
      raise exception 'O bloco pai deve pertencer ao mesmo cliente.' using errcode = '23503';
    end if;
    new.secao_id := coalesce(new.secao_id, pai.secao_id);
    new.vrf_id := coalesce(new.vrf_id, pai.vrf_id);
    if (new.secao_id, new.vrf_id) is distinct from (pai.secao_id, pai.vrf_id)
       or not new.prefixo << pai.prefixo then
      raise exception 'O bloco filho deve estar contido no pai e compartilhar seção e VRF.' using errcode = '23514';
    end if;
  end if;

  if exists (
    select 1 from public.subredes s where s.rede_pai_id = new.id
    and ((s.secao_id, s.vrf_id) is distinct from (new.secao_id, new.vrf_id) or not s.prefixo << new.prefixo)
  ) then
    raise exception 'A alteração deixaria um bloco filho fora dos limites ou do domínio do pai.' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.enderecos_ip e where e.subrede_id = new.id
    and (new.status = 'C' or not private.ipam_host_valido(e.endereco, new.prefixo))
  ) then
    raise exception 'A alteração tornaria inválido um endereço cadastrado neste bloco.' using errcode = '23514';
  end if;

  with recursive cadeia as (
    select s.id, s.rede_pai_id from public.subredes s where s.id = new.rede_pai_id
    union
    select s.id, s.rede_pai_id from public.subredes s join cadeia c on c.rede_pai_id = s.id
  )
  select coalesce(array_agg(id), '{}'::uuid[]) into ancestrais from cadeia;
  if new.id = any(ancestrais) then
    raise exception 'A hierarquia de sub-redes contém um ciclo.' using errcode = '23514';
  end if;
  if exists (select 1 from public.enderecos_ip e where e.subrede_id = any(ancestrais) and e.endereco <<= new.prefixo) then
    raise exception 'O novo bloco cobre um endereço já cadastrado em uma rede ancestral.' using errcode = '23514';
  end if;

  with recursive descendentes as (
    select s.id from public.subredes s where s.rede_pai_id = new.id
    union
    select s.id from public.subredes s join descendentes d on s.rede_pai_id = d.id
  )
  select s.prefixo into conflito from public.subredes s
  where s.cliente_id = new.cliente_id and s.vrf_id is not distinct from new.vrf_id
    and s.id <> new.id and s.prefixo && new.prefixo
    and not (s.id = any(ancestrais))
    and not exists (select 1 from descendentes d where d.id = s.id)
  limit 1;
  if found then
    raise exception 'O prefixo se sobrepõe a % na mesma VRF sem relação hierárquica.', conflito using errcode = '23514';
  end if;
  return new;
end;
$$;

create function private.ipam_validar_endereco() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rede public.subredes;
begin
  if tg_op = 'UPDATE' and (new.id, new.cliente_id, new.subrede_id) is distinct from (old.id, old.cliente_id, old.subrede_id) then
    raise exception 'O ID e o bloco de um endereço são permanentes.' using errcode = '23514';
  end if;
  perform private.ipam_travar(new.cliente_id);
  select * into rede from public.subredes where id = new.subrede_id and cliente_id = new.cliente_id;
  if not found then
    raise exception 'O bloco deve pertencer ao mesmo cliente.' using errcode = '23503';
  end if;
  if rede.status = 'C' or not private.ipam_host_valido(new.endereco, rede.prefixo) then
    raise exception 'Informe um endereço utilizável em um bloco que aceite endereços diretos.' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.subredes s where s.rede_pai_id = rede.id and new.endereco <<= s.prefixo
  ) then
    raise exception 'Cadastre o endereço no bloco filho mais específico.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.ipam_travar(uuid), private.ipam_validar_subrede(),
  private.ipam_validar_endereco() from public, anon, authenticated;
create trigger ipam_subrede_valida before insert or update on public.subredes
  for each row execute function private.ipam_validar_subrede();
create trigger ipam_endereco_valido before insert or update on public.enderecos_ip
  for each row execute function private.ipam_validar_endereco();

create function public.ipam_vlan_lote(
  p_cliente uuid, p_inicio integer, p_fim integer, p_nome text, p_equipamento uuid default null
) returns integer
language plpgsql set search_path = '' as $$
declare
  quantidade integer;
begin
  perform private.ipam_exigir_equipe();
  if p_inicio is null or p_fim is null or p_inicio < 1 or p_fim > 4094
     or p_fim < p_inicio or p_fim - p_inicio >= 512 then
    raise exception 'Informe uma faixa entre 1 e 4094, com até 512 VLANs.' using errcode = '22023';
  end if;
  if p_nome is null or length(btrim(p_nome)) = 0 or length(btrim(p_nome) || '-' || p_fim) > 100 then
    raise exception 'Informe um nome base que caiba com o número da VLAN em 100 caracteres.' using errcode = '22023';
  end if;
  if p_equipamento is not null and not exists (
    select 1 from public.equipamentos where id = p_equipamento and cliente_id = p_cliente
  ) then
    raise exception 'O equipamento deve pertencer ao cliente da VLAN.' using errcode = '23503';
  end if;
  insert into public.vlans(cliente_id, numero, nome, equipamento_id)
  select p_cliente, n, btrim(p_nome) || '-' || n, p_equipamento from generate_series(p_inicio, p_fim) n
  on conflict (cliente_id, numero) do nothing;
  get diagnostics quantidade = row_count;
  return quantidade;
end;
$$;

revoke all on function public.ipam_vlan_lote(uuid, integer, integer, text, uuid) from public, anon;
grant execute on function public.ipam_vlan_lote(uuid, integer, integer, text, uuid) to authenticated;

create function public.ipam_salvar_subrede(p_dados jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  dados public.subredes;
  gravada public.subredes;
begin
  perform private.ipam_exigir_equipe();
  dados := jsonb_populate_record(null::public.subredes, p_dados - 'prefixo');
  dados.prefixo := network((p_dados->>'prefixo')::inet);
  perform private.ipam_travar(dados.cliente_id);
  if p_id is not null and not exists (select 1 from public.subredes where id = p_id and cliente_id = dados.cliente_id) then
    raise exception 'Bloco não encontrado para edição.' using errcode = '22023';
  end if;

  insert into public.subredes(id, cliente_id, secao_id, vrf_id, rede_pai_id, prefixo, descricao, status,
    gateway, vlan_id, equipamento_id, interface, localizacao, observacoes)
  values (coalesce(p_id, gen_random_uuid()), dados.cliente_id, dados.secao_id, dados.vrf_id, dados.rede_pai_id,
    dados.prefixo, coalesce(dados.descricao, ''), coalesce(dados.status, 'A'), dados.gateway, dados.vlan_id,
    dados.equipamento_id, coalesce(dados.interface, ''), coalesce(dados.localizacao, ''), coalesce(dados.observacoes, ''))
  on conflict (id) do update set secao_id = excluded.secao_id, vrf_id = excluded.vrf_id,
    rede_pai_id = excluded.rede_pai_id, prefixo = excluded.prefixo, descricao = excluded.descricao,
    status = excluded.status, gateway = excluded.gateway, vlan_id = excluded.vlan_id,
    equipamento_id = excluded.equipamento_id, interface = excluded.interface,
    localizacao = excluded.localizacao, observacoes = excluded.observacoes
  returning * into gravada;

  insert into public.historico_ipam(cliente_id, subrede_id, usuario_id, acao, objeto_tipo, objeto_id, resumo, detalhes)
  values (gravada.cliente_id, gravada.id, auth.uid(), case when p_id is null then 'CREATE' else 'UPDATE' end,
    'subrede', gravada.id, gravada.prefixo::text, jsonb_build_object('prefixo', gravada.prefixo, 'status', gravada.status));
  return gravada.id;
end;
$$;

create function public.ipam_salvar_endereco(p_subrede uuid, p_dados jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cliente uuid;
  dados public.enderecos_ip;
  gravado public.enderecos_ip;
begin
  perform private.ipam_exigir_equipe();
  select cliente_id into cliente from public.subredes where id = p_subrede;
  if not found then raise exception 'Bloco não localizado.' using errcode = '22023'; end if;
  perform private.ipam_travar(cliente);
  if p_id is not null and not exists (select 1 from public.enderecos_ip where id = p_id and subrede_id = p_subrede) then
    raise exception 'Endereço não encontrado para edição.' using errcode = '22023';
  end if;
  dados := jsonb_populate_record(null::public.enderecos_ip, p_dados);
  insert into public.enderecos_ip(id, cliente_id, subrede_id, endereco, hostname, descricao, status, mac_address, responsavel, observacoes)
  values (coalesce(p_id, gen_random_uuid()), cliente, p_subrede, dados.endereco,
    coalesce(dados.hostname, ''), coalesce(dados.descricao, ''), coalesce(dados.status, 'A'), dados.mac_address,
    coalesce(dados.responsavel, ''), coalesce(dados.observacoes, ''))
  on conflict (id) do update set endereco = excluded.endereco, hostname = excluded.hostname,
    descricao = excluded.descricao, status = excluded.status, mac_address = excluded.mac_address,
    responsavel = excluded.responsavel, observacoes = excluded.observacoes
  returning * into gravado;

  insert into public.historico_ipam(cliente_id, subrede_id, usuario_id, acao, objeto_tipo, objeto_id, resumo, detalhes)
  values (cliente, p_subrede, auth.uid(), case when p_id is null then 'CREATE' else 'UPDATE' end,
    'endereco', gravado.id, host(gravado.endereco), jsonb_build_object('endereco', host(gravado.endereco), 'status', gravado.status));
  return gravado.id;
end;
$$;

revoke all on function public.ipam_salvar_subrede(jsonb, uuid), public.ipam_salvar_endereco(uuid, jsonb, uuid) from public, anon;
grant execute on function public.ipam_salvar_subrede(jsonb, uuid), public.ipam_salvar_endereco(uuid, jsonb, uuid) to authenticated;

commit;
