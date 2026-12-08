begin;

create type public.forma_pagamento as enum ('PIX', 'BOL', 'TRA');
create type public.status_pagamento as enum ('A', 'T', 'P');

create table public.financeiro_clientes (
  cliente_id uuid primary key references public.clientes(id) on delete restrict,
  valor_mensalidade numeric(10,2) not null check (valor_mensalidade between 0.01 and 99999999.99),
  dia_vencimento smallint not null check (dia_vencimento between 1 and 31),
  forma_pagamento public.forma_pagamento not null default 'PIX',
  observacoes text not null default ''
);

create table public.dados_contratuais (
  cliente_id uuid primary key references public.clientes(id) on delete restrict,
  endereco text not null default '' check (length(endereco) <= 255),
  nacionalidade text not null default 'brasileiro(a)' check (length(nacionalidade) <= 50),
  estado_civil text not null default '' check (length(estado_civil) <= 50),
  rg text not null default '' check (length(rg) <= 20),
  cpf text not null default '' check (length(cpf) <= 18)
);

create table public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  referencia text not null check (length(btrim(referencia)) between 1 and 20 and length(referencia) <= 20),
  valor numeric(10,2) not null check (valor between 0.01 and 99999999.99),
  data_vencimento date not null check (isfinite(data_vencimento)),
  data_pagamento date check (isfinite(data_pagamento)),
  status public.status_pagamento not null default 'A',
  unique (cliente_id, referencia),
  constraint pagamento_status_data_coerentes check ((status = 'P') = (data_pagamento is not null))
);
create index pagamentos_cliente_vencimento_idx on public.pagamentos(cliente_id, data_vencimento desc, id);

create table public.modelos_contrato (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 150 and length(nome) <= 150),
  texto_base text not null check (length(btrim(texto_base)) > 0)
);

create table public.contratos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete restrict,
  modelo_id uuid references public.modelos_contrato(id) on delete restrict,
  data_inicio date not null default ((statement_timestamp() at time zone 'America/Recife')::date) check (isfinite(data_inicio)),
  data_vencimento date not null check (isfinite(data_vencimento)),
  ativo boolean not null default true,
  arquivo_pdf text unique,
  arquivo_nome text,
  constraint contrato_vigencia_coerente check (data_vencimento >= data_inicio),
  constraint contrato_pdf_coerente check (
    (arquivo_pdf is null and arquivo_nome is null) or
    (arquivo_pdf is not null and arquivo_nome is not null and length(arquivo_nome) between 1 and 200
      and arquivo_pdf ~ ('^' || cliente_id::text || '/' || id::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.pdf$'))
  )
);
create index contratos_cliente_inicio_idx on public.contratos(cliente_id, data_inicio desc, id);
create index contratos_modelo_idx on public.contratos(modelo_id);

create function private.contrato_definir_vencimento() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.data_vencimento is null then
    new.data_vencimento := (new.data_inicio + interval '1 year')::date;
  end if;
  return new;
end;
$$;
revoke all on function private.contrato_definir_vencimento() from public, anon, authenticated;
create trigger definir_vencimento_contrato before insert or update of data_inicio, data_vencimento on public.contratos
for each row execute function private.contrato_definir_vencimento();

do $$
declare
  tabela text;
begin
  foreach tabela in array array['financeiro_clientes', 'dados_contratuais', 'pagamentos', 'modelos_contrato', 'contratos'] loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('revoke all on public.%I from anon, authenticated', tabela);
    execute format('grant select on public.%I to authenticated', tabela);
    execute format('create policy financeiro_equipe_insere on public.%I for insert to authenticated
      with check ((select private.equipe_erp()))', tabela);
    execute format('create policy financeiro_equipe_edita on public.%I for update to authenticated
      using ((select private.equipe_erp())) with check ((select private.equipe_erp()))', tabela);
  end loop;
  foreach tabela in array array['financeiro_clientes', 'dados_contratuais', 'modelos_contrato'] loop
    execute format('create policy financeiro_equipe_le on public.%I for select to authenticated
      using ((select private.equipe_erp()))', tabela);
  end loop;
end;
$$;

create policy pagamentos_leitura on public.pagamentos for select to authenticated
using ((select private.equipe_erp()) or cliente_id = (select private.cliente_erp()));
create policy contratos_leitura on public.contratos for select to authenticated
using ((select private.equipe_erp()) or (ativo and cliente_id = (select private.cliente_erp())));

grant insert (cliente_id, valor_mensalidade, dia_vencimento, forma_pagamento, observacoes),
  update (valor_mensalidade, dia_vencimento, forma_pagamento, observacoes)
  on public.financeiro_clientes to authenticated;
grant insert (cliente_id, endereco, nacionalidade, estado_civil, rg, cpf),
  update (endereco, nacionalidade, estado_civil, rg, cpf)
  on public.dados_contratuais to authenticated;
grant insert (cliente_id, referencia, valor, data_vencimento, data_pagamento, status),
  update (referencia, valor, data_vencimento, data_pagamento, status)
  on public.pagamentos to authenticated;
grant insert (nome, texto_base), update (nome, texto_base) on public.modelos_contrato to authenticated;
grant insert (cliente_id, modelo_id, data_inicio, data_vencimento, ativo),
  update (modelo_id, data_inicio, data_vencimento, ativo)
  on public.contratos to authenticated;

create function public.financeiro_resumo(p_cliente uuid)
returns table (valor_mensalidade numeric, dia_vencimento smallint, forma_pagamento public.forma_pagamento)
language sql stable security definer set search_path = '' as $$
  select f.valor_mensalidade, f.dia_vencimento, f.forma_pagamento
  from public.financeiro_clientes f
  where f.cliente_id = p_cliente
    and ((select private.equipe_erp()) or f.cliente_id = (select private.cliente_erp()));
$$;

create function public.contratos_listar(p_cliente uuid)
returns table (id uuid, modelo_nome text, data_inicio date, data_vencimento date, ativo boolean, tem_pdf boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, m.nome, c.data_inicio, c.data_vencimento, c.ativo, c.arquivo_pdf is not null
  from public.contratos c left join public.modelos_contrato m on m.id = c.modelo_id
  where c.cliente_id = p_cliente
    and ((select private.equipe_erp()) or (c.ativo and c.cliente_id = (select private.cliente_erp())))
  order by c.data_inicio desc, c.id;
$$;

-- A minuta disponibiliza somente os campos permitidos que o modelo referencia.
-- O cadastro do representante e as notas financeiras continuam restritos à equipe.
create function public.contrato_minuta(p_id uuid)
returns table (cliente_nome text, modelo_nome text, texto_base text, valores jsonb)
language sql stable security definer set search_path = '' as $$
  select cli.nome_fantasia, m.nome, m.texto_base, coalesce(campos.valores, '{}'::jsonb)
  from public.contratos c
  join public.modelos_contrato m on m.id = c.modelo_id
  join public.clientes cli on cli.id = c.cliente_id
  left join public.dados_contratuais dc on dc.cliente_id = c.cliente_id
  left join public.financeiro_clientes f on f.cliente_id = c.cliente_id
  cross join lateral (
    select jsonb_object_agg(v.chave, v.valor) as valores
    from (values
      ('cliente.nome_fantasia', cli.nome_fantasia),
      ('cliente.razao_social', cli.razao_social),
      ('cliente.cnpj', cli.cnpj),
      ('cliente.contato_principal', cli.contato_principal),
      ('cliente.email', cli.email),
      ('cliente.telefone', cli.telefone),
      ('cliente.endereco', dc.endereco),
      ('cliente.nacionalidade', dc.nacionalidade),
      ('cliente.estado_civil', dc.estado_civil),
      ('cliente.rg', dc.rg),
      ('cliente.cpf', dc.cpf),
      ('financeiro.valor_mensalidade', replace(f.valor_mensalidade::text, '.', ',')),
      ('financeiro.dia_vencimento', f.dia_vencimento::text),
      ('financeiro.forma_pagamento', f.forma_pagamento::text),
      ('financeiro.get_forma_pagamento_display', case f.forma_pagamento
        when 'PIX' then 'Pix' when 'BOL' then 'Boleto bancário' when 'TRA' then 'Transferência (TED/DOC)' end),
      ('contrato.data_inicio', to_char(c.data_inicio, 'DD/MM/YYYY')),
      ('contrato.data_vencimento', to_char(c.data_vencimento, 'DD/MM/YYYY'))
    ) v(chave, valor)
    where v.chave in (
      select r[1] from regexp_matches(m.texto_base, '\{\{[[:space:]]*([a-z_.]+)[[:space:]]*\}\}', 'g') r
    )
  ) campos
  where c.id = p_id and (
    (select private.equipe_erp()) or
    (c.ativo and c.arquivo_pdf is null and c.cliente_id = (select private.cliente_erp()))
  );
$$;

revoke all on function public.financeiro_resumo(uuid), public.contratos_listar(uuid),
  public.contrato_minuta(uuid) from public, anon;
grant execute on function public.financeiro_resumo(uuid), public.contratos_listar(uuid),
  public.contrato_minuta(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contratos-assinados', 'contratos-assinados', false, 10485760, array['application/pdf']);

create policy contratos_pdf_leitura on storage.objects for select to authenticated
using (
  bucket_id = 'contratos-assinados' and exists (
    select 1 from public.contratos c where c.arquivo_pdf = storage.objects.name
  )
);

commit;
