begin;

alter table public.perfis add column ativo boolean not null default true;

create or replace function private.equipe_erp() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis p
    where p.id = (select auth.uid()) and p.ativo and p.papel in ('admin', 'operador'));
$$;

create or replace function private.cliente_erp() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.cliente_id from public.perfis p where p.id = (select auth.uid()) and p.ativo;
$$;

create function private.exigir_admin_erp() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.perfis p where p.id = auth.uid() and p.ativo and p.papel = 'admin') then
    raise exception 'Operação restrita à administração.' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.exigir_admin_erp() from public, anon, authenticated;

create function public.erp_usuarios(p_busca text default '', p_id uuid default null, p_inicio integer default 0, p_limite integer default 25)
returns table(id uuid, email text, nome text, papel public.papel_erp, cliente_id uuid, ativo boolean, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.exigir_admin_erp();
  return query
    select u.id, u.email::text, p.nome, p.papel, p.cliente_id, p.ativo, count(*) over ()
    from auth.users u left join public.perfis p on p.id = u.id
    where u.email is not null and u.deleted_at is null and (p_id is null or u.id = p_id)
      and (btrim(coalesce(p_busca, '')) = '' or strpos(lower(u.email), lower(btrim(p_busca))) > 0
        or strpos(lower(coalesce(p.nome, '')), lower(btrim(p_busca))) > 0)
    order by lower(u.email), u.id
    offset greatest(0, p_inicio) limit least(greatest(1, p_limite), 100);
end;
$$;

create function public.erp_salvar_perfil(p_id uuid, p_nome text, p_papel public.papel_erp, p_cliente uuid default null, p_ativo boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin_erp();
  perform pg_advisory_xact_lock(hashtextextended('erp-administracao-perfis', 0));
  perform private.exigir_admin_erp();
  if p_id = auth.uid() then
    raise exception 'Use outra conta administrativa para editar o próprio acesso.' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_id and u.email is not null and u.deleted_at is null) then
    raise exception 'Conta indisponível.' using errcode = 'P0002';
  end if;
  insert into public.perfis (id, nome, papel, cliente_id, ativo)
  values (p_id, btrim(p_nome), p_papel, p_cliente, p_ativo)
  on conflict (id) do update set nome = excluded.nome, papel = excluded.papel,
    cliente_id = excluded.cliente_id, ativo = excluded.ativo;
end;
$$;

-- A chamada através do PostgREST confirma o banco e a migration de operação.
create function public.erp_health() returns boolean
language sql stable set search_path = '' as $$ select true; $$;

revoke all on function public.erp_usuarios(text, uuid, integer, integer),
  public.erp_salvar_perfil(uuid, text, public.papel_erp, uuid, boolean) from public, anon;
grant execute on function public.erp_usuarios(text, uuid, integer, integer),
  public.erp_salvar_perfil(uuid, text, public.papel_erp, uuid, boolean) to authenticated;
revoke all on function public.erp_health() from public;
grant execute on function public.erp_health() to anon, authenticated;

commit;
