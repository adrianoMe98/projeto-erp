begin;

create table private.financeiro_mp_ordens (
  id uuid primary key default gen_random_uuid(),
  pagamento_id uuid not null unique references public.pagamentos(id) on delete cascade,
  valor numeric(10,2) not null check (valor > 0),
  ordem text unique check (ordem ~ '^ORD[A-Z0-9]{10,50}$'),
  transacao text unique check (transacao ~ '^PAY[A-Z0-9]{10,50}$'),
  codigo text check (length(codigo) between 20 and 1024),
  criada_em timestamptz not null default now(),
  expira_em timestamptz,
  consultada_em timestamptz,
  estado text not null default 'reservada'
    check (estado in ('reservada', 'pendente', 'paga', 'encerrada', 'revisao'))
);

create function public.financeiro_mp_reservar(p_cliente uuid, p_pagamento uuid)
returns table(id uuid, valor numeric, criada_em timestamptz, ordem text)
language plpgsql security definer set search_path = '' as $$
declare
  valor_lancamento numeric;
begin
  if not private.equipe_erp() then
    raise exception 'Operação restrita à equipe.' using errcode = '42501';
  end if;
  select p.valor into valor_lancamento
  from public.pagamentos p join public.clientes c on c.id = p.cliente_id
  join public.financeiro_clientes f on f.cliente_id = p.cliente_id
  where p.id = p_pagamento and p.cliente_id = p_cliente and p.status <> 'P'
    and c.ativo and lower(c.email) ~ '^[a-z0-9._%+-]+@example[.]test$'
    and f.forma_pagamento = 'PIX'
  for update of p;
  if not found then return; end if;
  insert into private.financeiro_mp_ordens(pagamento_id, valor)
    values(p_pagamento, valor_lancamento) on conflict(pagamento_id) do nothing;
  return query
    select o.id, o.valor, o.criada_em, o.ordem from private.financeiro_mp_ordens o
    where o.pagamento_id = p_pagamento and o.valor = valor_lancamento;
end;
$$;

create function public.financeiro_mp_consultar(p_cliente uuid, p_pagamento uuid)
returns table(ordem text, codigo text, estado text, valor numeric, expira_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.ordem, case when p.status <> 'P' and p.valor = o.valor and o.estado = 'pendente'
      and o.expira_em > statement_timestamp() then o.codigo end,
    case when p.valor <> o.valor then 'revisao'
      when o.estado = 'pendente' and o.expira_em <= statement_timestamp() then 'expirada'
      else o.estado end,
    o.valor, o.expira_em
  from private.financeiro_mp_ordens o join public.pagamentos p on p.id = o.pagamento_id
  join public.clientes c on c.id = p.cliente_id
  where private.equipe_erp() and p.cliente_id = p_cliente and p.id = p_pagamento
    and c.ativo and lower(c.email) ~ '^[a-z0-9._%+-]+@example[.]test$';
$$;

create function public.financeiro_mp_confirmar(
  p_ref uuid, p_ordem text, p_transacao text, p_valor numeric, p_estado text,
  p_atualizada timestamptz, p_sandbox boolean, p_codigo text default null, p_expira timestamptz default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  tentativa private.financeiro_mp_ordens;
  lancamento public.pagamentos;
begin
  if p_estado is null or p_estado not in ('pendente','paga','encerrada')
    or p_atualizada is null or not isfinite(p_atualizada) then
    raise exception 'Resposta inválida.' using errcode = '22023';
  end if;
  -- A ordem e a baixa usam o mesmo bloqueio do lançamento.
  select p.* into lancamento
  from public.pagamentos p join private.financeiro_mp_ordens o on o.pagamento_id = p.id
  join public.clientes c on c.id = p.cliente_id
  where o.id = p_ref and c.ativo and lower(c.email) ~ '^[a-z0-9._%+-]+@example[.]test$'
  for update of p;
  if not found then return 'ignorada'; end if;
  select * into tentativa from private.financeiro_mp_ordens where id = p_ref for update;
  if tentativa.ordem is null and p_sandbox is not true then return 'ignorada'; end if;
  if tentativa.valor is distinct from p_valor
    or (tentativa.ordem is not null and tentativa.ordem is distinct from p_ordem)
    or (tentativa.transacao is not null and tentativa.transacao is distinct from p_transacao) then
    return 'divergente';
  end if;
  if tentativa.estado = 'revisao' then return 'revisao'; end if;
  if tentativa.estado = 'paga' then
    if p_estado = 'encerrada' and p_atualizada > tentativa.consultada_em then
      update private.financeiro_mp_ordens set estado = 'revisao', codigo = null where id = p_ref;
      return 'revisao';
    end if;
    return 'paga';
  end if;
  if tentativa.consultada_em > p_atualizada then return tentativa.estado; end if;
  if tentativa.estado = 'encerrada' and p_estado = 'pendente' then return 'encerrada'; end if;
  if lancamento.valor <> tentativa.valor or (lancamento.status = 'P' and p_estado = 'paga') then
    p_estado := 'revisao';
  end if;
  update private.financeiro_mp_ordens set ordem = p_ordem, transacao = p_transacao,
    estado = p_estado, codigo = case when p_estado = 'pendente' then coalesce(p_codigo,codigo) end,
    expira_em = coalesce(expira_em,p_expira), consultada_em = p_atualizada
    where id = p_ref;
  if p_estado = 'paga' then
    update public.pagamentos set status = 'P', data_pagamento = (p_atualizada at time zone 'America/Recife')::date
      where id = lancamento.id;
  end if;
  return p_estado;
end;
$$;

revoke all on private.financeiro_mp_ordens from public, anon, authenticated;
revoke all on function public.financeiro_mp_reservar(uuid,uuid),
  public.financeiro_mp_consultar(uuid,uuid),
  public.financeiro_mp_confirmar(uuid,text,text,numeric,text,timestamptz,boolean,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.financeiro_mp_reservar(uuid,uuid),
  public.financeiro_mp_consultar(uuid,uuid) to authenticated;
grant execute on function public.financeiro_mp_confirmar(uuid,text,text,numeric,text,timestamptz,boolean,text,timestamptz)
  to service_role;

commit;
