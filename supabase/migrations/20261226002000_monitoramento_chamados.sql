begin;

create table private.monitoramento_alertas (
  equipamento_id uuid not null references public.equipamentos(id) on delete cascade,
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{16}$'),
  inicio timestamptz not null check (isfinite(inicio)),
  chamado_id uuid not null,
  primary key(equipamento_id,fingerprint,inicio),
  foreign key(chamado_id) references public.chamados(id) on delete cascade deferrable initially deferred
);

create function public.monitoramento_abrir_chamado(p_equipamento uuid,p_fingerprint text,p_inicio timestamptz,p_alerta text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  cliente uuid;
  chamado uuid := gen_random_uuid();
begin
  if p_alerta is null or p_alerta !~ '^[A-Za-z0-9_.:-]{1,80}$' or p_inicio is null
    or p_inicio < statement_timestamp() - interval '30 days'
    or p_inicio > statement_timestamp() + interval '5 minutes' then return false; end if;
  select e.cliente_id into cliente from public.equipamentos e join public.clientes c on c.id=e.cliente_id
    where e.id=p_equipamento and e.ativo and c.ativo for share of e,c;
  if not found then return false; end if;
  insert into private.monitoramento_alertas(equipamento_id,fingerprint,inicio,chamado_id)
    values(p_equipamento,p_fingerprint,p_inicio,chamado) on conflict do nothing;
  if not found then return false; end if;
  insert into public.chamados(id,cliente_id,equipamento_id,titulo,descricao)
    values(chamado,cliente,p_equipamento,'Monitoramento · '||p_alerta,
      'Alerta aberto pelo monitoramento. Verifique o equipamento vinculado antes de iniciar o atendimento.');
  return true;
end;
$$;

revoke all on private.monitoramento_alertas from public, anon, authenticated;
revoke all on function public.monitoramento_abrir_chamado(uuid,text,timestamptz,text) from public, anon, authenticated;
grant execute on function public.monitoramento_abrir_chamado(uuid,text,timestamptz,text) to service_role;

commit;
