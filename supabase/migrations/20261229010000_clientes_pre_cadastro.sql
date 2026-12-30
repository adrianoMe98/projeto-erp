begin;

alter table public.clientes
  add column endereco text not null default '' check (length(endereco) <= 250),
  alter column cnpj drop not null,
  drop constraint clientes_contato_principal_check,
  add constraint clientes_contato_principal_check
    check (contato_principal = '' or length(btrim(contato_principal)) between 1 and 100),
  add constraint clientes_ativo_completo
    check (not ativo or (cnpj is not null and length(btrim(contato_principal)) >= 1));

alter policy clientes_criacao_equipe on public.clientes
  with check ((select private.equipe_erp()) and cnpj is not null);
alter policy clientes_edicao_equipe on public.clientes
  with check ((select private.equipe_erp()) and cnpj is not null);

create unique index clientes_pre_cadastro_nome_idx
  on public.clientes(lower(btrim(nome_fantasia))) where cnpj is null;

create function public.erp_pre_cadastrar_clientes(p_registros jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  item record;
  inseridos integer := 0;
begin
  perform private.exigir_admin_erp();
  if jsonb_typeof(p_registros) is distinct from 'array'
     or octet_length(p_registros::text) > 300000 then
    raise exception 'Lote de pré-cadastros inválido.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_registros) not between 1 and 300 then
    raise exception 'Envie de 1 a 300 clientes por lote.' using errcode = '22023';
  end if;
  for item in
    select btrim(nome_fantasia) as nome, coalesce(btrim(endereco), '') as endereco
      from jsonb_to_recordset(p_registros) as x(nome_fantasia text, endereco text)
      order by lower(btrim(nome_fantasia))
  loop
    if item.nome is null or length(item.nome) not between 1 and 150
       or length(item.endereco) > 250 then
      raise exception 'Confira o nome e o endereço dos clientes no arquivo.' using errcode = '22023';
    end if;
    insert into public.clientes(nome_fantasia, endereco, contato_principal, ativo)
      select item.nome, item.endereco, '', false
      where not exists (
        select 1 from public.clientes c where lower(btrim(c.nome_fantasia)) = lower(item.nome)
      )
      on conflict (lower(btrim(nome_fantasia))) where cnpj is null do nothing;
    if found then inseridos := inseridos + 1; end if;
  end loop;
  return jsonb_build_object('inseridos', inseridos, 'existentes', jsonb_array_length(p_registros) - inseridos);
end;
$$;

revoke all on function public.erp_pre_cadastrar_clientes(jsonb) from public, anon;
grant execute on function public.erp_pre_cadastrar_clientes(jsonb) to authenticated;

commit;
