begin;

create function public.ipam_importar_phpipam(
  p_cliente uuid,
  p_lote jsonb,
  p_confirmar boolean default false,
  p_esperado jsonb default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  bloco record;
  item record;
  rede public.subredes;
  pai public.subredes;
  vlan uuid;
  resumo jsonb;
  blocos_novos integer := 0;
  enderecos_novos integer := 0;
  vlans_novas integer := 0;
  blocos_existentes integer := 0;
  enderecos_existentes integer := 0;
  vlans_existentes integer := 0;
begin
  perform private.exigir_admin_erp();
  if jsonb_typeof(p_lote->'blocos') is distinct from 'array'
     or jsonb_typeof(p_lote->'enderecos') is distinct from 'array'
     or jsonb_typeof(p_lote->'vlans') is distinct from 'array'
     or octet_length(p_lote::text) > 2500000 then
    raise exception 'Lote de importação inválido ou acima do limite.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lote->'blocos') not between 1 and 2000
     or jsonb_array_length(p_lote->'enderecos') > 5000
     or jsonb_array_length(p_lote->'vlans') > 4094 then
    raise exception 'Quantidade de registros acima do limite do lote.' using errcode = '22023';
  end if;
  perform private.ipam_travar(p_cliente);

  -- A prévia executa as mesmas regras da importação e reverte todo o lote.
  begin
    for item in
      select * from jsonb_to_recordset(p_lote->'vlans') as x(numero smallint, nome text)
      order by numero
    loop
      insert into public.vlans(cliente_id, numero, nome)
      values (p_cliente, item.numero, item.nome)
      on conflict (cliente_id, numero) do nothing;
      if found then vlans_novas := vlans_novas + 1;
      else vlans_existentes := vlans_existentes + 1;
      end if;
    end loop;

    for bloco in
      select * from jsonb_to_recordset(p_lote->'blocos')
        as x(prefixo cidr, descricao text, vlan smallint)
      order by masklen(prefixo), prefixo
    loop
      if exists (select 1 from public.subredes
        where cliente_id = p_cliente and vrf_id is null and prefixo = bloco.prefixo) then
        blocos_existentes := blocos_existentes + 1;
        continue;
      end if;
      select * into pai from public.subredes
        where cliente_id = p_cliente and vrf_id is null and prefixo >> bloco.prefixo
        order by masklen(prefixo) desc limit 1;
      select id into vlan from public.vlans
        where cliente_id = p_cliente and numero = bloco.vlan;
      if bloco.vlan is not null and vlan is null then
        raise exception 'O bloco referencia uma VLAN ausente no lote.' using errcode = '23503';
      end if;
      perform public.ipam_salvar_subrede(jsonb_build_object(
        'cliente_id', p_cliente, 'prefixo', bloco.prefixo, 'descricao', bloco.descricao,
        'rede_pai_id', pai.id, 'secao_id', pai.secao_id, 'vlan_id', vlan));
      blocos_novos := blocos_novos + 1;
    end loop;

    for item in
      select * from jsonb_to_recordset(p_lote->'enderecos') as x(
        prefixo cidr, endereco inet, hostname text, descricao text, estado public.status_endereco,
        mac macaddr, responsavel text, observacoes text)
    loop
      select * into rede from public.subredes
        where cliente_id = p_cliente and vrf_id is null and prefixo = item.prefixo;
      if not found then
        raise exception 'Um endereço referencia um bloco ausente.' using errcode = '23503';
      end if;
      if exists (select 1 from public.enderecos_ip where subrede_id = rede.id and endereco = item.endereco) then
        enderecos_existentes := enderecos_existentes + 1;
        continue;
      end if;
      if length(item.observacoes) > 2048 then
        raise exception 'As observações de um endereço excedem o limite.' using errcode = '22023';
      end if;
      perform public.ipam_salvar_endereco(rede.id, jsonb_build_object(
        'endereco', item.endereco, 'hostname', item.hostname, 'descricao', item.descricao,
        'status', item.estado, 'mac_address', item.mac, 'responsavel', item.responsavel,
        'observacoes', item.observacoes));
      enderecos_novos := enderecos_novos + 1;
    end loop;

    resumo := jsonb_build_object(
      'blocosNovos', blocos_novos, 'blocosExistentes', blocos_existentes,
      'enderecosNovos', enderecos_novos, 'enderecosExistentes', enderecos_existentes,
      'vlansNovas', vlans_novas, 'vlansExistentes', vlans_existentes);
    if p_confirmar is not true then
      raise sqlstate 'PIP01';
    end if;
    if p_esperado is distinct from resumo then
      raise exception 'O IPAM mudou após a prévia. Gere uma nova prévia antes de confirmar.'
        using errcode = '22023';
    end if;
  exception when sqlstate 'PIP01' then
    null;
  end;
  return resumo;
end;
$$;

revoke all on function public.ipam_importar_phpipam(uuid, jsonb, boolean, jsonb) from public, anon;
grant execute on function public.ipam_importar_phpipam(uuid, jsonb, boolean, jsonb) to authenticated;

commit;
