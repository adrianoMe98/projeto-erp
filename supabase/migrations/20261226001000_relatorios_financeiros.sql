begin;

create table private.financeiro_lembretes_manuais (
  id uuid primary key default gen_random_uuid(),
  pagamento_id uuid not null references public.pagamentos(id) on delete cascade,
  canal text not null check (canal in ('whatsapp','telegram')),
  registrado_em timestamptz not null default now(),
  dia date not null default ((statement_timestamp() at time zone 'America/Recife')::date),
  unique (pagamento_id,canal,dia)
);

create function public.financeiro_registrar_lembrete(p_pagamento uuid, p_canal text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.equipe_erp() then
    raise exception 'Operação restrita à equipe.' using errcode = '42501';
  end if;
  insert into private.financeiro_lembretes_manuais(pagamento_id,canal)
    select p.id, p_canal
    from public.pagamentos p join public.financeiro_clientes f on f.cliente_id = p.cliente_id
    join public.clientes c on c.id = p.cliente_id
    where p.id = p_pagamento and p.status <> 'P' and c.ativo and (
      (p_canal = 'whatsapp' and f.whatsapp_cobranca is not null)
      or (p_canal = 'telegram' and f.telegram_cobranca is not null))
    on conflict do nothing;
  return found;
end;
$$;

create function public.financeiro_historico_lembretes(p_cliente uuid, p_mes date)
returns table(id uuid, registrado_em timestamptz, referencia text, canal text, resultado text)
language sql stable security definer set search_path = '' as $$
  select avisos.id, avisos.registrado_em, p.referencia, avisos.canal, avisos.resultado
  from public.pagamentos p
  join lateral (
    select t.id,t.criado_em as registrado_em,'telegram' as canal,t.estado as resultado
      from private.telegram_envios t where t.pagamento_id = p.id
    union all
    select m.id,m.registrado_em,m.canal,'informado' from private.financeiro_lembretes_manuais m
      where m.pagamento_id = p.id
  ) avisos on true
  where private.equipe_erp() and p.cliente_id = p_cliente
    and avisos.registrado_em >= (p_mes::timestamp at time zone 'America/Recife')
    and avisos.registrado_em < ((p_mes + interval '1 month') at time zone 'America/Recife')
    and avisos.registrado_em >= statement_timestamp() - interval '180 days';
$$;

-- O histórico novo guarda apenas metadados por até 180 dias.
select cron.schedule('erp-financeiro-reter-lembretes', '37 4 * * *',
  $job$delete from private.financeiro_lembretes_manuais where registrado_em < now() - interval '180 days';$job$);

create table public.financeiro_despesas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete restrict,
  descricao text not null check (length(btrim(descricao)) between 3 and 100),
  valor numeric(10,2) not null check (valor > 0),
  data date not null check (isfinite(data)),
  cancelada boolean not null default false
);
create index financeiro_despesas_data_idx on public.financeiro_despesas(data,id);
alter table public.financeiro_despesas enable row level security;
revoke all on public.financeiro_despesas from public, anon, authenticated;
grant select, insert (cliente_id,descricao,valor,data), update (cancelada)
  on public.financeiro_despesas to authenticated;
create policy despesas_equipe on public.financeiro_despesas for all to authenticated
  using ((select private.equipe_erp())) with check ((select private.equipe_erp()));

create function public.financeiro_painel(p_mes date, p_cliente uuid default null)
returns table(recebido_caixa numeric, despesas_caixa numeric, saldo_caixa numeric,
  cobrado numeric, recebido_competencia numeric, a_receber numeric, atrasado numeric)
language sql stable set search_path = '' as $$
  with caixa as (
    select coalesce(sum(p.valor),0) as recebido from public.pagamentos p
    where p.status = 'P' and p.data_pagamento >= p_mes and p.data_pagamento < p_mes + interval '1 month'
      and (p_cliente is null or p.cliente_id = p_cliente)
  ), saidas as (
    select coalesce(sum(d.valor),0) as total from public.financeiro_despesas d
    where not d.cancelada and d.data >= p_mes and d.data < p_mes + interval '1 month'
      and (p_cliente is null or d.cliente_id = p_cliente)
  ), carteira as (
    select coalesce(sum(t.valor),0) as total,
      coalesce(sum(t.valor) filter (where t.estado = 'pago'),0) as recebido,
      coalesce(sum(t.valor) filter (where t.estado <> 'pago'),0) as aberto,
      coalesce(sum(t.valor) filter (where t.estado = 'atrasado'),0) as atraso
    from public.financeiro_totais_mes(p_mes,p_cliente) t
  )
  select caixa.recebido, saidas.total, caixa.recebido - saidas.total,
    carteira.total, carteira.recebido, carteira.aberto, carteira.atraso
  from caixa cross join saidas cross join carteira where (select private.equipe_erp());
$$;

create function public.financeiro_relatorio_horas(p_mes date, p_cliente uuid default null)
returns table(cliente_id uuid, empresa text, franquia integer, consumidas numeric, saldo numeric)
language sql stable set search_path = '' as $$
  with apontadas as (
    select ch.cliente_id, sum(a.tempo_gasto) as total
    from public.apontamentos a join public.chamados ch on ch.id = a.chamado_id
    where a.data >= p_mes and a.data < p_mes + interval '1 month'
      and (p_cliente is null or ch.cliente_id = p_cliente)
    group by ch.cliente_id
  )
  select c.id,c.nome_fantasia,c.franquia_horas,coalesce(a.total,0),c.franquia_horas-coalesce(a.total,0)
  from public.clientes c left join apontadas a on a.cliente_id = c.id
  where (select private.equipe_erp()) and (p_cliente is null or c.id = p_cliente);
$$;

create table private.financeiro_renovacoes_vistas (
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  vencimento date not null,
  etapa integer not null check (etapa in (30,7,0)),
  registrada_em timestamptz not null default now(),
  primary key(contrato_id,vencimento,etapa)
);

create function public.financeiro_renovacoes(p_cliente uuid default null)
returns table(id uuid, cliente_id uuid, empresa text, vencimento date, dias int, etapa integer, visto boolean)
language sql stable security definer set search_path = '' as $$
  with proximos as (
    select t.id,t.cliente_id,c.nome_fantasia,t.data_vencimento,
      t.data_vencimento - (statement_timestamp() at time zone 'America/Recife')::date as dias
    from public.contratos t join public.clientes c on c.id = t.cliente_id
    where t.ativo and c.ativo and (p_cliente is null or c.id = p_cliente)
  ), etapas as (
    select p.*, case when p.dias <= 0 then 0 when p.dias <= 7 then 7 else 30 end as etapa
    from proximos p where p.dias <= 30
  )
  select e.id,e.cliente_id,e.nome_fantasia,e.data_vencimento,e.dias,e.etapa, v.contrato_id is not null
  from etapas e left join private.financeiro_renovacoes_vistas v
    on v.contrato_id = e.id and v.vencimento = e.data_vencimento and v.etapa = e.etapa
  where private.equipe_erp();
$$;

create function public.financeiro_confirmar_renovacao(p_id uuid,p_vencimento date,p_etapa integer)
returns void language sql security definer set search_path = '' as $$
  insert into private.financeiro_renovacoes_vistas(contrato_id,vencimento,etapa)
  select r.id,r.vencimento,r.etapa from public.financeiro_renovacoes() r
  where private.equipe_erp() and r.id=p_id and r.vencimento=p_vencimento and r.etapa=p_etapa
  on conflict do nothing;
$$;

revoke all on private.financeiro_lembretes_manuais, private.financeiro_renovacoes_vistas
  from public, anon, authenticated;
revoke all on function public.financeiro_registrar_lembrete(uuid,text),
  public.financeiro_historico_lembretes(uuid,date), public.financeiro_painel(date,uuid),
  public.financeiro_relatorio_horas(date,uuid), public.financeiro_renovacoes(uuid),
  public.financeiro_confirmar_renovacao(uuid,date,integer) from public, anon, authenticated;
grant execute on function public.financeiro_registrar_lembrete(uuid,text),
  public.financeiro_historico_lembretes(uuid,date), public.financeiro_painel(date,uuid),
  public.financeiro_relatorio_horas(date,uuid), public.financeiro_renovacoes(uuid),
  public.financeiro_confirmar_renovacao(uuid,date,integer) to authenticated;

commit;
