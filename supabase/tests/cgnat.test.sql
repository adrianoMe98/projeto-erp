begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(23);

insert into auth.users (id, email) values
  ('81000000-0000-4000-8000-000000000001', 'cgnat-operador@example.test'),
  ('81000000-0000-4000-8000-000000000002', 'cgnat-a@example.test'),
  ('81000000-0000-4000-8000-000000000003', 'cgnat-b@example.test');
insert into public.clientes (id, nome_fantasia, cnpj, contato_principal) values
  ('82000000-0000-4000-8000-000000000001', 'Operadora A', 'CGNATTEST00101', 'A'),
  ('82000000-0000-4000-8000-000000000002', 'Operadora B', 'CGNATTEST00202', 'B');
insert into public.perfis (id, nome, papel, cliente_id) values
  ('81000000-0000-4000-8000-000000000001', 'Operador', 'operador', null),
  ('81000000-0000-4000-8000-000000000002', 'Cliente A', 'cliente', '82000000-0000-4000-8000-000000000001'),
  ('81000000-0000-4000-8000-000000000003', 'Cliente B', 'cliente', '82000000-0000-4000-8000-000000000002');
insert into public.cgnat_planos
  (id, cliente_id, nome, rede_privada, rede_publica, porta_inicial, porta_final, portas_por_assinante) values
  ('83000000-0000-4000-8000-000000000001', '82000000-0000-4000-8000-000000000001', 'Paridade Django', '100.64.0.0/29', '198.51.100.10/32', 1024, 65535, 1024),
  ('83000000-0000-4000-8000-000000000002', '82000000-0000-4000-8000-000000000001', 'Dois IPs públicos', '100.64.0.0/29', '198.51.100.10/31', 1792, 1983, 64),
  ('83000000-0000-4000-8000-000000000003', '82000000-0000-4000-8000-000000000002', 'Host único', '100.64.1.9/32', '198.51.100.7/32', 65472, 65535, 64);
insert into public.cgnat_planos
  (id, cliente_id, nome, rede_privada, rede_publica, portas_por_assinante, limite_assinantes)
values ('83000000-0000-4000-8000-000000000004', '82000000-0000-4000-8000-000000000001',
  'Limite legado', '100.65.0.0/19', '198.51.100.0/24', 64, 4096);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is(cardinality(public.cgnat_gerar('83000000-0000-4000-8000-000000000001',
  array['routeros6','routeros7','iptables','nftables']::public.destino_cgnat[])), 4,
  'gera as quatro plataformas com uma chamada');
select is((select count(distinct mapeamentos)::integer from public.cgnat_geracoes where plano_id = '83000000-0000-4000-8000-000000000001'), 1, 'todas as plataformas têm o mesmo mapa');
select is((select jsonb_array_length(mapeamentos) from public.cgnat_geracoes where plano_id = '83000000-0000-4000-8000-000000000001' and destino = 'routeros6'), 6, 'a rede legada /29 tem seis hosts');
select is((select mapeamentos->0 from public.cgnat_geracoes where plano_id = '83000000-0000-4000-8000-000000000001' and destino = 'routeros6'),
  '{"ip_privado":"100.64.0.1","ip_publico":"198.51.100.10","porta_inicial":1024,"porta_final":2047}'::jsonb,
  'o primeiro assinante tem a mesma faixa do Django');
select is((select (mapeamentos->1->>'porta_inicial')::integer from public.cgnat_geracoes where plano_id = '83000000-0000-4000-8000-000000000001' and destino = 'routeros6'),
  2048, 'a segunda faixa começa após a primeira');
select lives_ok($$select public.cgnat_gerar('83000000-0000-4000-8000-000000000002', array['iptables']::public.destino_cgnat[], true)$$, 'gera relatório compartilhado');
select is((select mapeamentos->3 from public.cgnat_geracoes where plano_id = '83000000-0000-4000-8000-000000000002'),
  '{"ip_privado":"100.64.0.4","ip_publico":"198.51.100.11","porta_inicial":1792,"porta_final":1855}'::jsonb, 'a faixa reinicia no segundo IP público /31');
select lives_ok($$select public.cgnat_gerar('83000000-0000-4000-8000-000000000003', array['nftables']::public.destino_cgnat[], true)$$, 'aceita /32 como host único');
select is((select mapeamentos->0->'porta_final' from public.cgnat_geracoes where plano_id = '83000000-0000-4000-8000-000000000003'), '65535'::jsonb, 'usa a última porta sem exceder o limite IPv4');
select throws_ok($$update public.cgnat_planos set porta_inicial = 60000 where id = '83000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'rejeita capacidade insuficiente');
select throws_ok($$update public.cgnat_planos set rede_privada = '10.0.0.0/24' where id = '83000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'restringe a rede privada ao RFC 6598');
select throws_ok($$update public.cgnat_planos set rede_publica = '100.64.0.1/32' where id = '83000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'rejeita redes sobrepostas');
select throws_ok($$select public.cgnat_gerar('83000000-0000-4000-8000-000000000001', array['nftables','nftables']::public.destino_cgnat[])$$,
  '22023', null, 'rejeita destinos duplicados na mesma geração');
select lives_ok($$select public.cgnat_gerar('83000000-0000-4000-8000-000000000004', array['routeros7']::public.destino_cgnat[])$$,
  'gera o limite de 4.096 assinantes do Django');
select is((select jsonb_array_length(mapeamentos) from public.cgnat_geracoes where plano_id = '83000000-0000-4000-8000-000000000004'),
  4096, 'a geração fica limitada aos 4.096 endereços solicitados');
select throws_ok($$update public.cgnat_planos set limite_assinantes = 7 where id = '83000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'limite não pode exceder a quantidade de endereços privados');
update public.cgnat_planos set nome = 'Plano renomeado' where id = '83000000-0000-4000-8000-000000000001';
select is((select plano_nome from public.cgnat_geracoes where plano_id = '83000000-0000-4000-8000-000000000001' limit 1),
  'Paridade Django', 'editar o plano conserva o retrato da geração');
select throws_ok($$update public.cgnat_geracoes set dados = '{}'$$, '42501', null, 'equipe não altera o retrato diretamente');

select set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from public.cgnat_planos), 0, 'cliente não lê configurações internas dos planos');
select is((select array_agg(plano_nome) from public.cgnat_geracoes), array['Dois IPs públicos'], 'cliente só lê gerações próprias compartilhadas');
select throws_ok($$select public.cgnat_gerar('83000000-0000-4000-8000-000000000002', array['iptables']::public.destino_cgnat[])$$,
  '42501', null, 'cliente não gera arquivos');
with tentativas as (update public.cgnat_geracoes set disponivel_cliente = false returning id)
select is((select count(*)::integer from tentativas), 0, 'cliente não revoga o compartilhamento');
set local role anon;
select throws_ok($$select public.cgnat_gerar('83000000-0000-4000-8000-000000000002', array['iptables']::public.destino_cgnat[])$$,
  '42501', null, 'visitante não executa geração');

select * from finish();
rollback;
