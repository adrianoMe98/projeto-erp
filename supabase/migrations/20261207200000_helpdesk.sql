begin;

alter table public.clientes
  add column franquia_horas integer not null default 10 check (franquia_horas >= 0);

create type public.status_chamado as enum ('A', 'E', 'G', 'C', 'X');
create type public.tipo_equipamento as enum ('R', 'S', 'O', 'V');

create table public.equipamentos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  nome text not null check (length(btrim(nome)) between 1 and 100),
  tipo public.tipo_equipamento not null,
  ip_gerencia inet check (masklen(ip_gerencia) = case family(ip_gerencia) when 4 then 32 else 128 end),
  ativo boolean not null default true,
  unique (cliente_id, nome),
  unique (id, cliente_id)
);

create table public.chamados (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  titulo text not null check (length(btrim(titulo)) >= 5 and length(titulo) <= 200),
  descricao text not null check (length(btrim(descricao)) >= 10),
  equipamento_id uuid,
  status public.status_chamado not null default 'A',
  tempo_acumulado_segundos bigint not null default 0 check (tempo_acumulado_segundos >= 0),
  hora_inicio_cronometro timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chamados_equipamento_cliente_fkey
    foreign key (equipamento_id, cliente_id) references public.equipamentos(id, cliente_id)
    on delete set null (equipamento_id),
  check ((status = 'E') = (hora_inicio_cronometro is not null))
);
create index chamados_cliente_status_idx on public.chamados(cliente_id, status, created_at desc);
create index chamados_equipamento_idx on public.chamados(equipamento_id);

create table public.apontamentos (
  id uuid primary key default gen_random_uuid(),
  chamado_id uuid not null references public.chamados(id) on delete cascade,
  data date not null default (statement_timestamp() at time zone 'America/Recife')::date,
  descricao_atividade text not null check (length(btrim(descricao_atividade)) > 0),
  tempo_gasto numeric(7, 2) not null check (tempo_gasto between 0.01 and 99999.99),
  origem text not null default 'manual' check (origem in ('manual', 'cronometro'))
);
create index apontamentos_chamado_data_idx on public.apontamentos(chamado_id, data desc);

create trigger chamados_atualizados before update on public.chamados
for each row execute function private.atualizar_timestamp();

-- O UPDATE detém o bloqueio da linha. Cada transição lê o estado gravado
-- pelo escritor anterior e lança o apontamento na mesma transação.
create function private.transicao_cronometro() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  instante timestamptz := clock_timestamp();
  horas numeric;
begin
  if new.status = old.status then
    return new;
  end if;

  if old.status = 'E' then
    new.tempo_acumulado_segundos := old.tempo_acumulado_segundos
      + greatest(trunc(extract(epoch from instante - old.hora_inicio_cronometro)), 0)::bigint;
    new.hora_inicio_cronometro := null;
  end if;

  if new.status = 'E' then
    new.hora_inicio_cronometro := instante;
  elsif new.status = 'C' then
    horas := round(new.tempo_acumulado_segundos::numeric / 3600, 2);
    if horas > 0 then
      insert into public.apontamentos(chamado_id, data, descricao_atividade, tempo_gasto, origem)
      values (old.id, (instante at time zone 'America/Recife')::date,
        'Fechamento automático. Tempo contabilizado pelo sistema.', horas, 'cronometro');
    end if;
    new.tempo_acumulado_segundos := 0;
  elsif new.status = 'X' then
    new.tempo_acumulado_segundos := 0;
  end if;
  return new;
end;
$$;
revoke all on function private.transicao_cronometro() from public, anon, authenticated;
create trigger chamados_cronometro before update of status on public.chamados
for each row execute function private.transicao_cronometro();

alter table public.equipamentos enable row level security;
alter table public.chamados enable row level security;
alter table public.apontamentos enable row level security;

revoke all on public.equipamentos, public.chamados, public.apontamentos from anon, authenticated;
grant select on public.equipamentos, public.chamados, public.apontamentos to authenticated;
grant insert (cliente_id, nome, tipo, ip_gerencia) on public.equipamentos to authenticated;
grant insert (cliente_id, titulo, descricao, equipamento_id) on public.chamados to authenticated;
grant update (titulo, descricao, equipamento_id, status) on public.chamados to authenticated;
grant insert (chamado_id, descricao_atividade, tempo_gasto) on public.apontamentos to authenticated;

create policy equipamentos_leitura_equipe on public.equipamentos for select to authenticated
using ((select private.equipe_erp()));
create policy equipamentos_criacao_equipe on public.equipamentos for insert to authenticated
with check ((select private.equipe_erp()));

create policy chamados_leitura on public.chamados for select to authenticated
using ((select private.equipe_erp()) or cliente_id = (select private.cliente_erp()));
create policy chamados_abertura on public.chamados for insert to authenticated
with check (
  (select private.equipe_erp()) or (
    cliente_id = (select private.cliente_erp()) and equipamento_id is null
  )
);
create policy chamados_edicao_equipe on public.chamados for update to authenticated
using ((select private.equipe_erp())) with check ((select private.equipe_erp()));

create policy apontamentos_leitura_equipe on public.apontamentos for select to authenticated
using ((select private.equipe_erp()));
create policy apontamentos_criacao_equipe on public.apontamentos for insert to authenticated
with check ((select private.equipe_erp()));

-- A equipe consulta o detalhe dos apontamentos. O cliente recebe apenas o agregado.
create function public.saldo_horas(
  p_cliente_id uuid,
  p_instante timestamptz default statement_timestamp()
) returns table (franquia integer, consumidas numeric, saldo numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  mes date := date_trunc('month', p_instante at time zone 'America/Recife')::date;
begin
  if ((select private.equipe_erp()) or p_cliente_id = (select private.cliente_erp())) is not true then
    raise exception 'Acesso ao saldo de horas não autorizado.' using errcode = '42501';
  end if;

  return query
    with consumo as (
      select coalesce(sum(a.tempo_gasto), 0) as horas
      from public.apontamentos a
      join public.chamados ch on ch.id = a.chamado_id
      where ch.cliente_id = p_cliente_id and a.data >= mes and a.data < mes + interval '1 month'
    )
    select c.franquia_horas, consumo.horas, c.franquia_horas - consumo.horas
    from public.clientes c cross join consumo
    where c.id = p_cliente_id;
end;
$$;
revoke all on function public.saldo_horas(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.saldo_horas(uuid, timestamptz) to authenticated;

commit;
