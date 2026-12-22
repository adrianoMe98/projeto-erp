begin;

-- Os dois telefones são consentimentos independentes para abrir um rascunho.
alter table public.financeiro_clientes add column telegram_cobranca text
  check (telegram_cobranca ~ '^\+[1-9][0-9]{9,14}$');
grant insert (telegram_cobranca), update (telegram_cobranca)
  on public.financeiro_clientes to authenticated;

create table private.pix_recebimento (
  unico boolean primary key default true check (unico),
  chave text not null check (length(chave) between 1 and 77 and
    (chave ~ '^\+[1-9][0-9]{9,14}$'
     or chave ~ '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
     or chave ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$')),
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create function public.financeiro_chave_pix() returns text
language sql stable security definer set search_path = '' as $$
  select chave from private.pix_recebimento
  where private.equipe_erp() or auth.role() = 'service_role';
$$;

create function public.financeiro_salvar_pix(p_chave text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin_erp();
  if p_chave = '' then
    delete from private.pix_recebimento;
  else
    insert into private.pix_recebimento (chave, atualizado_por)
    values (p_chave, auth.uid())
    on conflict (unico) do update set chave = excluded.chave,
      atualizado_por = excluded.atualizado_por, atualizado_em = now();
  end if;
end;
$$;

-- O cliente fornece à administração um código de uso único recebido no chat privado.
create table private.telegram_codigos (
  chat_id bigint primary key check (chat_id > 0),
  codigo uuid unique not null default gen_random_uuid(),
  expira_em timestamptz not null default now() + interval '30 minutes'
);
create table private.telegram_vinculos (
  cliente_id uuid primary key references public.financeiro_clientes(cliente_id) on delete cascade,
  chat_id bigint not null unique check (chat_id > 0),
  avisos integer not null check (avisos in (2,3)),
  autorizado_em timestamptz not null default now(),
  autorizado_por uuid references auth.users(id) on delete set null
);

create function public.telegram_comando(p_chat bigint, p_comando text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  codigo_gerado uuid;
begin
  delete from private.telegram_codigos where expira_em <= now();
  if p_comando = 'stop' then
    delete from private.telegram_codigos where chat_id = p_chat;
    delete from private.telegram_vinculos where chat_id = p_chat;
    return 'cancelado';
  elsif p_comando = 'start' then
    if exists (select 1 from private.telegram_vinculos where chat_id = p_chat) then
      return 'vinculado';
    end if;
    insert into private.telegram_codigos (chat_id) values (p_chat)
    on conflict (chat_id) do update set expira_em = excluded.expira_em
    returning codigo into codigo_gerado;
    return codigo_gerado::text;
  end if;
  raise exception 'Comando inválido.' using errcode = '22023';
end;
$$;

create function public.financeiro_agendar_telegram(p_cliente uuid, p_avisos integer, p_codigo uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  chat bigint;
begin
  perform private.exigir_admin_erp();
  if p_avisos = 0 then
    delete from private.telegram_vinculos where cliente_id = p_cliente;
    return;
  end if;
  if p_avisos is null or p_avisos not in (2,3) or not exists (
    select 1 from public.financeiro_clientes f join public.clientes c on c.id = f.cliente_id
    where f.cliente_id = p_cliente and c.ativo and f.forma_pagamento = 'PIX'
      and f.recorrencia_inicio is not null
  ) then
    raise exception 'Confira a recorrência e a forma de pagamento.' using errcode = '22023';
  end if;
  if p_codigo is null then
    update private.telegram_vinculos set avisos = p_avisos where cliente_id = p_cliente;
    if found then return; end if;
  else
    delete from private.telegram_codigos where codigo = p_codigo and expira_em > now()
    returning chat_id into chat;
    if found then
      insert into private.telegram_vinculos(cliente_id, chat_id, avisos, autorizado_por)
        values(p_cliente, chat, p_avisos, auth.uid());
      return;
    end if;
  end if;
  raise exception 'Código inválido ou expirado.' using errcode = '22023';
end;
$$;

create function public.financeiro_avisos_telegram(p_cliente uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select avisos from private.telegram_vinculos
  where cliente_id = p_cliente and private.equipe_erp();
$$;

-- Reserva antes da requisição externa. Uma resposta perdida nunca dispara novo envio.
create table private.telegram_envios (
  id uuid primary key default gen_random_uuid(),
  pagamento_id uuid not null references public.pagamentos(id) on delete cascade,
  dia date not null,
  etapa integer not null check (etapa in (-3,0,3)),
  estado text not null default 'reservado' check (estado in ('reservado','aceito','recusado','incerto')),
  criado_em timestamptz not null default now(),
  unique(pagamento_id, dia),
  unique(pagamento_id, etapa)
);

create function public.financeiro_lembretes(p_pagamentos uuid[])
returns table(pagamento_id uuid, telegram_cobranca text, avisos integer, ultimo_dia date, resultado text)
language sql stable security definer set search_path = '' as $$
  select p.id, f.telegram_cobranca, v.avisos, ultimo.dia, ultimo.estado
  from public.pagamentos p join public.financeiro_clientes f on f.cliente_id = p.cliente_id
  left join private.telegram_vinculos v on v.cliente_id = p.cliente_id
  left join lateral (
    select dia, estado from private.telegram_envios e
    where e.pagamento_id = p.id order by dia desc limit 1
  ) ultimo on true
  where private.equipe_erp() and p.id = any(p_pagamentos);
$$;

create function private.telegram_reservar(agora timestamp)
returns table(envio_id uuid, chat_id text, nome_fantasia text, referencia text,
  valor numeric, data_vencimento date, etapa integer)
language sql set search_path = '' as $$
  with proximo as (
    select p.id, v.chat_id, c.nome_fantasia, p.referencia, p.valor, p.data_vencimento,
           agora::date - p.data_vencimento as etapa
    from public.pagamentos p join public.clientes c on c.id = p.cliente_id
    join public.financeiro_clientes f on f.cliente_id = c.id
    join private.telegram_vinculos v on v.cliente_id = c.id
    where agora::time >= time '09:00' and agora::time < time '18:00'
      and c.ativo and p.status <> 'P' and f.forma_pagamento = 'PIX'
      and p.competencia >= f.recorrencia_inicio
      and (agora::date - p.data_vencimento in (0,3)
        or (v.avisos = 3 and agora::date - p.data_vencimento = -3))
      and not exists (select 1 from private.telegram_envios e where e.pagamento_id = p.id
        and (e.etapa = agora::date - p.data_vencimento or e.dia = agora::date))
    order by p.data_vencimento, p.id limit 1 for update of p, f, c, v skip locked
  ), reserva as (
    insert into private.telegram_envios (pagamento_id, dia, etapa)
    select id, agora::date, etapa from proximo on conflict do nothing returning id, pagamento_id
  )
  select r.id, p.chat_id::text, p.nome_fantasia, p.referencia, p.valor, p.data_vencimento, p.etapa
  from reserva r join proximo p on p.id = r.pagamento_id;
$$;

create function public.telegram_reservar()
returns table(envio_id uuid, chat_id text, nome_fantasia text, referencia text,
  valor numeric, data_vencimento date, etapa integer)
language sql security definer set search_path = '' as $$
  select * from private.telegram_reservar(statement_timestamp() at time zone 'America/Recife');
$$;

create function public.telegram_finalizar(p_envio uuid, p_estado text) returns void
language sql security definer set search_path = '' as $$
  update private.telegram_envios set estado = p_estado where id = p_envio
    and estado = 'reservado' and p_estado in ('aceito','recusado','incerto');
$$;

revoke all on private.pix_recebimento, private.telegram_codigos, private.telegram_vinculos,
  private.telegram_envios from public, anon, authenticated;
revoke all on function private.telegram_reservar(timestamp), public.telegram_reservar(),
  public.telegram_finalizar(uuid,text), public.telegram_comando(bigint,text),
  public.financeiro_chave_pix(), public.financeiro_salvar_pix(text),
  public.financeiro_avisos_telegram(uuid), public.financeiro_lembretes(uuid[]),
  public.financeiro_agendar_telegram(uuid,integer,uuid) from public, anon, authenticated;
grant execute on function public.telegram_reservar(), public.telegram_finalizar(uuid,text),
  public.telegram_comando(bigint,text), public.financeiro_chave_pix() to service_role;
grant execute on function public.financeiro_chave_pix(), public.financeiro_salvar_pix(text),
  public.financeiro_avisos_telegram(uuid), public.financeiro_lembretes(uuid[]),
  public.financeiro_agendar_telegram(uuid,integer,uuid) to authenticated;

commit;
