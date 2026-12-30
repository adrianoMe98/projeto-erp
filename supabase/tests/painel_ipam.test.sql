begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

insert into auth.users(id, email) values
  ('71000000-0000-4000-8000-000000000001', 'painel-equipe@example.test'),
  ('71000000-0000-4000-8000-000000000002', 'painel-cliente@example.test');
insert into public.clientes(id, nome_fantasia, cnpj, contato_principal) values
  ('72000000-0000-4000-8000-000000000001', 'Painel A', 'IPAMPAINEL0001', 'Contato A'),
  ('72000000-0000-4000-8000-000000000002', 'Painel B', 'IPAMPAINEL0002', 'Contato B');
insert into public.perfis(id, nome, papel, cliente_id) values
  ('71000000-0000-4000-8000-000000000001', 'Operador', 'operador', null),
  ('71000000-0000-4000-8000-000000000002', 'Cliente A', 'cliente', '72000000-0000-4000-8000-000000000001');
insert into public.subredes(id, cliente_id, prefixo) values
  ('73000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000002', '203.0.113.0/24'),
  ('73000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000001', '2001:db8::/32');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok($$
  select public.ipam_criar_bloco('{"cliente_id":"72000000-0000-4000-8000-000000000001","prefixo":"192.0.2.13/23"}', true)
$$, 'cria pai e filhos /24 na mesma operação');
select is((select count(*)::integer from public.subredes
  where cliente_id = '72000000-0000-4000-8000-000000000001' and prefixo <<= '192.0.2.0/23'::cidr),
  3, 'fatiamento IPv4 normaliza o CIDR e grava três blocos');
select is((select status::text from public.subredes
  where cliente_id = '72000000-0000-4000-8000-000000000001' and prefixo = '192.0.2.0/23'::cidr),
  'C', 'pai fatiado fica como contêiner');

select lives_ok($$
  select public.ipam_subdividir((select id from public.subredes
    where cliente_id = '72000000-0000-4000-8000-000000000001' and prefixo = '192.0.2.0/24'::cidr), 31, 2)
$$, 'aloca dois enlaces contíguos no filho');
select is((select lacuna from public.ipam_painel_listar(p_cliente => '72000000-0000-4000-8000-000000000001')
  where prefixo = '192.0.2.0/24'::cidr),
  '192.0.2.4/30', 'a lacuna pula os dois filhos');
select is((select count(*)::integer from public.ipam_painel_listar(p_cliente => '72000000-0000-4000-8000-000000000001', p_uso => 'ptp')),
  2, 'atalho PTP restringe os resultados à família e máscaras corretas');
select is((select total_v4 from public.ipam_painel_metricas(p_cliente => '72000000-0000-4000-8000-000000000001')),
  '510', 'capacidade de IPv4 contabiliza o pai uma vez');
select is((select total_v6 from public.ipam_painel_metricas(p_cliente => '72000000-0000-4000-8000-000000000001')),
  (2::numeric ^ 96)::text, 'capacidade de IPv6 chega sem perda de precisão');
select throws_ok($$
  select public.ipam_criar_bloco('{"cliente_id":"72000000-0000-4000-8000-000000000001","prefixo":"10.0.0.0/15"}', true)
$$, '22023', null, 'nega fatiamento que ultrapassa 256 filhos');
select is((select count(*)::integer from public.subredes where prefixo = '10.0.0.0/15'::cidr),
  0, 'não deixa pai parcial de uma operação recusada');

select lives_ok($$
  select public.ipam_arquivar((select id from public.subredes
    where cliente_id = '72000000-0000-4000-8000-000000000001' and prefixo = '192.0.2.0/31'::cidr))
$$, 'equipe pode desativar o bloco');
select is((select lacuna from public.ipam_painel_listar(p_cliente => '72000000-0000-4000-8000-000000000001')
  where prefixo = '192.0.2.0/24'::cidr), '192.0.2.4/30', 'desativação mantém a reserva do prefixo');

select set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select total_v4 from public.ipam_painel_metricas(p_cliente => '72000000-0000-4000-8000-000000000002')),
  '0', 'métricas do painel respeitam RLS');
select throws_ok($$
  select public.ipam_arquivar('73000000-0000-4000-8000-000000000002')
$$, '42501', null, 'cliente não pode desativar o próprio bloco');

select * from finish();
rollback;
