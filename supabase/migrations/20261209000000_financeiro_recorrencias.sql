begin;

alter table public.financeiro_clientes
  add column recorrencia_inicio date
    check (isfinite(recorrencia_inicio) and extract(day from recorrencia_inicio) = 1),
  add column whatsapp_cobranca text
    check (whatsapp_cobranca ~ '^\+[1-9][0-9]{9,14}$');
grant insert (recorrencia_inicio, whatsapp_cobranca),
  update (recorrencia_inicio, whatsapp_cobranca) on public.financeiro_clientes to authenticated;

alter table public.pagamentos
  add column competencia date
    check (isfinite(competencia) and extract(day from competencia) = 1);
create unique index pagamentos_cliente_competencia_uidx
  on public.pagamentos (cliente_id, competencia) where competencia is not null;

create function private.financeiro_gerar_mes(p_mes date, p_cliente uuid default null)
returns integer language plpgsql set search_path = '' as $$
declare
  referencia_mes text;
  nome_mes text;
  ano_mes text;
  ultimo_dia integer;
  gerados integer;
begin
  if p_mes is null or not isfinite(p_mes) or extract(day from p_mes) <> 1 then
    raise exception 'Informe o primeiro dia da competência.' using errcode = '22023';
  end if;
  referencia_mes := to_char(p_mes, 'MM/YYYY');
  ano_mes := to_char(p_mes, 'YYYY');
  nome_mes := (array['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'])[extract(month from p_mes)::integer];
  ultimo_dia := extract(day from p_mes + interval '1 month - 1 day')::integer;

  insert into public.pagamentos (cliente_id, referencia, competencia, valor, data_vencimento)
  select f.cliente_id, referencia_mes, p_mes, f.valor_mensalidade,
    p_mes + least(f.dia_vencimento, ultimo_dia) - 1
  from public.financeiro_clientes f join public.clientes c on c.id = f.cliente_id
  where c.ativo and f.recorrencia_inicio <= p_mes
    and (p_cliente is null or f.cliente_id = p_cliente)
    and not exists (
      select 1 from public.pagamentos p where p.cliente_id = f.cliente_id
      and btrim(lower(p.referencia)) in (
        referencia_mes, to_char(p_mes, 'YYYY-MM'), nome_mes || '/' || ano_mes,
        replace(nome_mes, 'ç', 'c') || '/' || ano_mes, 'mensalidade ' || referencia_mes
      )
    )
  on conflict do nothing;
  get diagnostics gerados = row_count;
  return gerados;
end;
$$;

create function public.financeiro_gerar_recorrencias(p_mes date, p_cliente uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if not private.equipe_erp() then
    raise exception 'Operação restrita à equipe.' using errcode = '42501';
  end if;
  return private.financeiro_gerar_mes(p_mes, p_cliente);
end;
$$;

create view public.financeiro_carteira with (security_invoker = true) as
select p.id, p.cliente_id, c.nome_fantasia, c.ativo as cliente_ativo, p.referencia, p.valor,
  p.data_vencimento, p.data_pagamento,
  coalesce(p.competencia, date_trunc('month', p.data_vencimento::timestamp)::date) as mes,
  p.competencia is not null as recorrente,
  f.forma_pagamento, f.whatsapp_cobranca,
  case
    when p.status = 'P' then 'pago'
    when p.data_vencimento < (statement_timestamp() at time zone 'America/Recife')::date then 'atrasado'
    when p.data_vencimento = (statement_timestamp() at time zone 'America/Recife')::date then 'vence_hoje'
    else 'a_vencer'
  end as estado
from public.pagamentos p join public.clientes c on c.id = p.cliente_id
left join public.financeiro_clientes f on f.cliente_id = p.cliente_id
where (select private.equipe_erp());

create function public.financeiro_totais_mes(p_mes date, p_cliente uuid default null)
returns table(estado text, quantidade bigint, valor numeric)
language sql stable set search_path = '' as $$
  select c.estado, count(*), sum(c.valor)
  from public.financeiro_carteira c
  where c.mes = p_mes and (p_cliente is null or c.cliente_id = p_cliente)
  group by c.estado;
$$;

revoke all on function private.financeiro_gerar_mes(date, uuid) from public, anon, authenticated;
revoke all on function public.financeiro_gerar_recorrencias(date, uuid),
  public.financeiro_totais_mes(date, uuid) from public, anon, authenticated;
grant execute on function public.financeiro_gerar_recorrencias(date, uuid),
  public.financeiro_totais_mes(date, uuid) to authenticated;
revoke all on public.financeiro_carteira from public, anon, authenticated;
grant select on public.financeiro_carteira to authenticated;

-- A rotina só cria lançamentos internos de perfis com competência inicial definida.
create extension if not exists pg_cron;
select cron.schedule('erp-financeiro-recorrencias', '5 3 * * *',
  $job$select private.financeiro_gerar_mes(date_trunc('month',
    statement_timestamp() at time zone 'America/Recife')::date);$job$);

commit;
