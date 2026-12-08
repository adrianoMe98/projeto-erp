begin;

create table private.pix_simulado_config (
  unico boolean primary key default true check (unico),
  habilitado boolean not null default false
);
insert into private.pix_simulado_config default values;
revoke all on private.pix_simulado_config from public, anon, authenticated, service_role;

create function public.pix_simulado_habilitado() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.pix_simulado_config where habilitado);
$$;
revoke all on function public.pix_simulado_habilitado() from public, anon;
grant execute on function public.pix_simulado_habilitado() to authenticated, service_role;

create type public.status_pix_simulado as enum ('pendente', 'paga', 'expirada', 'cancelada');

create unique index pagamentos_pix_cliente_idx on public.pagamentos (id, cliente_id);

create table public.pix_cobrancas (
  id uuid primary key default gen_random_uuid(),
  pagamento_id uuid not null,
  cliente_id uuid not null,
  txid text not null unique
    default upper(replace(gen_random_uuid()::text, '-', ''))
    check (txid ~ '^[A-F0-9]{32}$'),
  valor numeric(10,2) not null check (valor between 0.01 and 99999999.99),
  descricao text not null check (length(btrim(descricao)) between 1 and 140),
  status public.status_pix_simulado not null default 'pendente',
  criado_em timestamptz not null default statement_timestamp(),
  expira_em timestamptz not null default (statement_timestamp() + interval '1 day')
    check (expira_em > criado_em and isfinite(expira_em)),
  pago_em timestamptz check (isfinite(pago_em)),
  foreign key (pagamento_id, cliente_id) references public.pagamentos (id, cliente_id) on delete restrict,
  check ((status = 'paga') = (pago_em is not null))
);
create unique index pix_cobranca_atual_idx on public.pix_cobrancas (pagamento_id)
  where status in ('pendente', 'paga');
create index pix_cobrancas_cliente_idx on public.pix_cobrancas (cliente_id, pagamento_id);

create table public.pix_eventos (
  origem text not null check (origem in ('manual', 'webhook')),
  evento_id text not null check (length(btrim(evento_id)) between 1 and 100),
  cobranca_id uuid not null references public.pix_cobrancas(id) on delete restrict,
  valor numeric(10,2) not null check (valor between 0.01 and 99999999.99),
  pago_em timestamptz not null check (isfinite(pago_em)),
  processado_em timestamptz not null default statement_timestamp(),
  primary key (origem, evento_id)
);
create index pix_eventos_cobranca_idx on public.pix_eventos (cobranca_id, processado_em desc);

alter table public.pix_cobrancas enable row level security;
alter table public.pix_eventos enable row level security;
revoke all on public.pix_cobrancas, public.pix_eventos from anon, authenticated;
grant select on public.pix_cobrancas, public.pix_eventos to authenticated;

create policy pix_cobrancas_leitura on public.pix_cobrancas for select to authenticated
using (
  (select public.pix_simulado_habilitado())
  and ((select private.equipe_erp()) or cliente_id = (select private.cliente_erp()))
);
create policy pix_eventos_equipe on public.pix_eventos for select to authenticated
using ((select public.pix_simulado_habilitado()) and (select private.equipe_erp()));

create function public.pix_criar_cobranca(p_pagamento uuid, p_cliente uuid, p_descricao text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pagamento public.pagamentos%rowtype;
  cobranca public.pix_cobrancas%rowtype;
begin
  if not private.equipe_erp() then
    raise exception 'Operação restrita à equipe.' using errcode = '42501';
  end if;
  if not public.pix_simulado_habilitado() then
    raise exception 'Pix simulado desativado.' using errcode = '55000';
  end if;
  if p_descricao is null or length(btrim(p_descricao)) not between 1 and 140 then
    raise exception 'Informe uma descrição de até 140 caracteres.' using errcode = '22023';
  end if;

  select * into pagamento from public.pagamentos p
  where p.id = p_pagamento and p.cliente_id = p_cliente for update;
  if not found then raise exception 'Lançamento indisponível.' using errcode = 'P0002'; end if;
  if pagamento.status = 'P' then
    raise exception 'O lançamento já está pago.' using errcode = '22023';
  end if;

  select * into cobranca from public.pix_cobrancas c
  where c.pagamento_id = pagamento.id and c.status in ('pendente', 'paga') for update;
  if found then
    if cobranca.status = 'paga' then
      raise exception 'Já houve uma baixa simulada para este lançamento.' using errcode = '22023';
    end if;
    if cobranca.expira_em > statement_timestamp() and cobranca.valor = pagamento.valor then
      return cobranca.id;
    end if;
    update public.pix_cobrancas c
    set status = case when cobranca.expira_em <= statement_timestamp()
      then 'expirada'::public.status_pix_simulado else 'cancelada'::public.status_pix_simulado end
    where c.id = cobranca.id;
  end if;

  insert into public.pix_cobrancas (pagamento_id, cliente_id, valor, descricao)
  values (pagamento.id, pagamento.cliente_id, pagamento.valor, btrim(p_descricao))
  returning id into cobranca.id;
  return cobranca.id;
end;
$$;

-- A chave do evento é serializada entre cobranças. Depois, a ordem é
-- lançamento e cobrança, também usada durante criação e renovação.
create function private.pix_confirmar(
  p_origem text, p_evento text, p_txid text, p_valor numeric, p_pago_em timestamptz
) returns boolean
language plpgsql set search_path = '' as $$
declare
  cobranca public.pix_cobrancas%rowtype;
  pagamento public.pagamentos%rowtype;
  evento public.pix_eventos%rowtype;
  instante timestamptz := coalesce(p_pago_em, statement_timestamp());
begin
  if not public.pix_simulado_habilitado() then
    raise exception 'Pix simulado desativado.' using errcode = '55000';
  end if;
  if p_evento is null or length(btrim(p_evento)) not between 1 and 100
    or p_valor is null or p_valor not between 0.01 and 99999999.99 or p_valor <> trunc(p_valor, 2)
    or not isfinite(instante) then
    raise exception 'Dados da confirmação inválidos.' using errcode = '22023';
  end if;

  select * into cobranca from public.pix_cobrancas c where c.txid = p_txid;
  if not found then raise exception 'Cobrança indisponível.' using errcode = 'P0002'; end if;

  perform pg_advisory_xact_lock(hashtextextended('pix-simulado:' || p_origem || ':' || btrim(p_evento), 0));
  select * into evento from public.pix_eventos e
  where e.origem = p_origem and e.evento_id = btrim(p_evento);
  if found then
    if evento.cobranca_id <> cobranca.id or evento.valor <> p_valor then
      raise exception 'O identificador já foi usado com outros dados.' using errcode = '23505';
    end if;
    return false;
  end if;
  if p_valor <> cobranca.valor then
    raise exception 'O valor do evento não corresponde à cobrança.' using errcode = '22023';
  end if;

  select * into pagamento from public.pagamentos p
  where p.id = cobranca.pagamento_id and p.cliente_id = cobranca.cliente_id for update;
  select * into cobranca from public.pix_cobrancas c where c.id = cobranca.id for update;

  if cobranca.status <> 'paga' then
    if cobranca.status <> 'pendente' or cobranca.expira_em <= statement_timestamp() then
      raise exception 'A cobrança não está disponível para confirmação.' using errcode = '22023';
    end if;
    if pagamento.valor is distinct from cobranca.valor or pagamento.status = 'P' then
      raise exception 'O lançamento foi alterado ou já está pago.' using errcode = '22023';
    end if;
    update public.pagamentos
    set status = 'P', data_pagamento = (instante at time zone 'America/Recife')::date
    where id = pagamento.id;
    update public.pix_cobrancas set status = 'paga', pago_em = instante
    where id = cobranca.id returning * into cobranca;
  end if;

  insert into public.pix_eventos (origem, evento_id, cobranca_id, valor, pago_em)
  values (p_origem, btrim(p_evento), cobranca.id, cobranca.valor, cobranca.pago_em);
  return true;
end;
$$;
revoke all on function private.pix_confirmar(text, text, text, numeric, timestamptz) from public, anon, authenticated;

create function public.pix_simular_pagamento(p_cobranca uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  cobranca public.pix_cobrancas%rowtype;
begin
  if not private.equipe_erp() then
    raise exception 'Operação restrita à equipe.' using errcode = '42501';
  end if;
  select * into cobranca from public.pix_cobrancas c where c.id = p_cobranca;
  if not found then raise exception 'Cobrança indisponível.' using errcode = 'P0002'; end if;
  return private.pix_confirmar('manual', 'sim-' || cobranca.id, cobranca.txid, cobranca.valor, null);
end;
$$;

create function public.pix_confirmar_webhook(
  p_evento text, p_txid text, p_valor numeric, p_pago_em timestamptz default null
) returns boolean
language sql security definer set search_path = '' as $$
  select private.pix_confirmar('webhook', p_evento, p_txid, p_valor, p_pago_em);
$$;

revoke all on function public.pix_criar_cobranca(uuid, uuid, text), public.pix_simular_pagamento(uuid)
  from public, anon;
grant execute on function public.pix_criar_cobranca(uuid, uuid, text), public.pix_simular_pagamento(uuid)
  to authenticated;
revoke all on function public.pix_confirmar_webhook(text, text, numeric, timestamptz)
  from public, anon, authenticated;
grant execute on function public.pix_confirmar_webhook(text, text, numeric, timestamptz) to service_role;

commit;
