begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(44);

insert into auth.users(id, email) values
  ('41000000-0000-4000-8000-000000000001','ipam-equipe@example.test'),
  ('41000000-0000-4000-8000-000000000002','ipam-a@example.test'),
  ('41000000-0000-4000-8000-000000000003','ipam-b@example.test'),
  ('41000000-0000-4000-8000-000000000004','ipam-pendente@example.test');
insert into public.clientes(id, nome_fantasia, cnpj, contato_principal) values
  ('42000000-0000-4000-8000-000000000001','IPAM A','IPAMTEST000101','Contato A'),
  ('42000000-0000-4000-8000-000000000002','IPAM B','IPAMTEST000202','Contato B');
insert into public.perfis(id, nome, papel, cliente_id) values
  ('41000000-0000-4000-8000-000000000001','Operador','operador',null),
  ('41000000-0000-4000-8000-000000000002','Cliente A','cliente','42000000-0000-4000-8000-000000000001'),
  ('41000000-0000-4000-8000-000000000003','Cliente B','cliente','42000000-0000-4000-8000-000000000002');
insert into public.equipamentos(id, cliente_id, nome, tipo) values
  ('43000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001','Roteador próprio','R'),
  ('43000000-0000-4000-8000-000000000002','42000000-0000-4000-8000-000000000002','OLT reservada','O');
insert into public.secoes_ipam(id, cliente_id, nome) values
  ('44000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001','Backbone'),
  ('44000000-0000-4000-8000-000000000002','42000000-0000-4000-8000-000000000001','Acesso');
insert into public.vrfs(id, cliente_id, nome) values
  ('45000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001','Laboratório');
insert into public.subredes(id, cliente_id, secao_id, vrf_id, prefixo, descricao) values
  ('46000000-0000-4000-8000-000000000001','42000000-0000-4000-8000-000000000001','44000000-0000-4000-8000-000000000001',null,'192.0.2.0/24','Raiz A'),
  ('46000000-0000-4000-8000-000000000002','42000000-0000-4000-8000-000000000002',null,null,'192.0.2.0/24','Raiz B'),
  ('46000000-0000-4000-8000-000000000003','42000000-0000-4000-8000-000000000001',null,'45000000-0000-4000-8000-000000000001','192.0.2.0/24','Outra VRF'),
  ('46000000-0000-4000-8000-000000000004','42000000-0000-4000-8000-000000000001',null,'45000000-0000-4000-8000-000000000001','::/0','Superbloco'),
  ('46000000-0000-4000-8000-000000000005','42000000-0000-4000-8000-000000000001',null,null,'::1/128','Host IPv6'),
  ('46000000-0000-4000-8000-000000000006','42000000-0000-4000-8000-000000000001',null,null,'2001:db8::/32','Bloco IPv6'),
  ('46000000-0000-4000-8000-000000000007','42000000-0000-4000-8000-000000000001',null,null,'198.51.100.0/31','Enlace'),
  ('46000000-0000-4000-8000-000000000008','42000000-0000-4000-8000-000000000001',null,null,'198.51.100.2/32','Host IPv4'),
  ('46000000-0000-4000-8000-000000000009','42000000-0000-4000-8000-000000000001',null,null,'203.0.112.0/22','Mapa no limite'),
  ('46000000-0000-4000-8000-000000000010','42000000-0000-4000-8000-000000000001',null,null,'198.51.102.0/24','Desativação');
insert into public.subredes(id, cliente_id, rede_pai_id, prefixo) values
  ('46000000-0000-4000-8000-000000000011','42000000-0000-4000-8000-000000000001','46000000-0000-4000-8000-000000000001','192.0.2.128/25');
insert into public.enderecos_ip(cliente_id, subrede_id, endereco, hostname, status) values
  ('42000000-0000-4000-8000-000000000001','46000000-0000-4000-8000-000000000001','192.0.2.5','reservado-inativo','D'),
  ('42000000-0000-4000-8000-000000000001','46000000-0000-4000-8000-000000000010','198.51.102.1','primeiro-inativo','D'),
  ('42000000-0000-4000-8000-000000000002','46000000-0000-4000-8000-000000000002','192.0.2.2','hostname-privado-b','A');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.subredes where prefixo = '192.0.2.0/24'::cidr), 3, 'prefixo igual em cliente e VRF distintos');
select is((select secao_id::text from public.subredes where id = '46000000-0000-4000-8000-000000000011'),
  '44000000-0000-4000-8000-000000000001', 'filho herda a seção');
select is(public.ipam_previa('46000000-0000-4000-8000-000000000004',16,2),
  array['::/16','1::/16']::cidr[], '::/0 preserva a família IPv6 na prévia');
select is(public.ipam_previa('46000000-0000-4000-8000-000000000006',48,2),
  array['2001:db8::/48','2001:db8:1::/48']::cidr[], 'IPv6 /32 oferece próximos /48');
select is((select proximo_ip from public.ipam_utilizacao('46000000-0000-4000-8000-000000000005')),
  '::1', 'host IPv6 baixo é sugerido corretamente');
select is((select total from public.ipam_utilizacao('46000000-0000-4000-8000-000000000004')),
  '340282366920938463463374607431768211456', 'contagem de /0 preserva precisão de 128 bits');
select is((select utilizaveis from public.ipam_utilizacao('46000000-0000-4000-8000-000000000007')),
  '2', 'IPv4 /31 tem dois endereços utilizáveis');
select is((select proximo_ip from public.ipam_utilizacao('46000000-0000-4000-8000-000000000008')),
  '198.51.100.2', 'IPv4 /32 oferece o endereço único');
select is((select proximo_ip from public.ipam_utilizacao('46000000-0000-4000-8000-000000000010')),
  '198.51.102.2', 'endereço desativado não é oferecido como livre');
select is((select ocupados from public.ipam_utilizacao('46000000-0000-4000-8000-000000000001')),
  '128', 'utilização inclui o filho, recorta o broadcast e reserva o endereço desativado');
select is(jsonb_array_length(public.ipam_mapa('46000000-0000-4000-8000-000000000009')),1024,'mapa retorna 1024 posições completas');
select is(public.ipam_mapa('46000000-0000-4000-8000-000000000006'),'[]'::jsonb,'mapa não enumera bloco grande');
select is(public.ipam_mapa('46000000-0000-4000-8000-000000000001')->5->>'estado','D','mapa identifica desativado');
select is(public.ipam_mapa('46000000-0000-4000-8000-000000000001')->130->>'estado','S','mapa identifica filho');
select throws_ok($$select public.ipam_previa('46000000-0000-4000-8000-000000000006',48,257)$$,'22023',null,'limite de 256 blocos');
select throws_ok($$select public.ipam_subdividir('46000000-0000-4000-8000-000000000007',32,3)$$,'22023',null,'rejeita alocação que não cabe por inteiro');
select is((select count(*)::integer from public.subredes where rede_pai_id = '46000000-0000-4000-8000-000000000007'),0,'falha não cria filhos');
select is((select count(*)::integer from public.historico_ipam where subrede_id = '46000000-0000-4000-8000-000000000007'),0,'falha não grava histórico');
select is(public.ipam_subdividir('46000000-0000-4000-8000-000000000006',48,2),
  array['2001:db8::/48','2001:db8:1::/48']::cidr[], 'subdivisão cria todos os blocos');
select is((select count(*)::integer from public.historico_ipam where subrede_id = '46000000-0000-4000-8000-000000000006' and acao = 'SPLIT'),
  1,'subdivisão registra um evento atômico');

select throws_ok($$select public.ipam_salvar_subrede('{"cliente_id":"42000000-0000-4000-8000-000000000001","prefixo":"192.0.2.64/26"}')$$,
  '23514',null,'sobreposição na VRF padrão exige relação pai e filho');
select throws_ok($$select public.ipam_salvar_subrede('{"cliente_id":"42000000-0000-4000-8000-000000000001","rede_pai_id":"46000000-0000-4000-8000-000000000001","prefixo":"192.0.2.0/26"}')$$,
  '23514',null,'filho não cobre endereço cadastrado no pai');
select throws_ok($$select public.ipam_salvar_subrede('{"cliente_id":"42000000-0000-4000-8000-000000000001","rede_pai_id":"46000000-0000-4000-8000-000000000001","secao_id":"44000000-0000-4000-8000-000000000002","prefixo":"192.0.2.64/26"}')$$,
  '23514',null,'filho não troca a seção');
select throws_ok($$select public.ipam_salvar_subrede('{"cliente_id":"42000000-0000-4000-8000-000000000001","prefixo":"192.0.2.0/25","secao_id":"44000000-0000-4000-8000-000000000001"}','46000000-0000-4000-8000-000000000001')$$,
  '23514',null,'redimensionar não pode deixar filho de fora');
select throws_ok($$select public.ipam_salvar_subrede('{"cliente_id":"42000000-0000-4000-8000-000000000001","prefixo":"198.51.102.128/25"}','46000000-0000-4000-8000-000000000010')$$,
  '23514',null,'redimensionar não pode deixar IP de fora');
select throws_ok($$select public.ipam_salvar_subrede('{"cliente_id":"42000000-0000-4000-8000-000000000001","prefixo":"203.0.113.32/28","gateway":"203.0.113.32"}')$$,
  '23514',null,'endereço de rede não é um gateway válido');
select throws_ok($$select public.ipam_salvar_subrede('{"cliente_id":"42000000-0000-4000-8000-000000000001","prefixo":"198.51.104.0/24","equipamento_id":"43000000-0000-4000-8000-000000000002"}')$$,
  '23503',null,'equipamento de outro cliente é rejeitado');
select throws_ok($$select public.ipam_salvar_endereco('46000000-0000-4000-8000-000000000001','{"endereco":"192.0.2.129"}')$$,
  '23514',null,'IP deve ser cadastrado no bloco mais específico');
select lives_ok($$select public.ipam_salvar_endereco('46000000-0000-4000-8000-000000000005','{"endereco":"::1", "hostname":"NET-A"}')$$,
  'equipe documenta host IPv6');
select is((select proximo_ip from public.ipam_utilizacao('46000000-0000-4000-8000-000000000005')),
  null::text,'IPv6 /128 fica esgotado após o cadastro');
select is((select count(*)::integer from public.ipam_listar('net-a')),1,'busca encontra bloco por hostname');
select is(public.ipam_vlan_lote('42000000-0000-4000-8000-000000000001',100,102,'POP'),3,'lote cria toda a faixa');
select is(public.ipam_vlan_lote('42000000-0000-4000-8000-000000000001',102,103,'NOVO'),1,'lote preserva número já cadastrado');
select throws_ok($$select public.ipam_vlan_lote('42000000-0000-4000-8000-000000000001',1,513,'GRANDE')$$,
  '22023',null,'lote aceita até 512 VLANs');
select throws_ok($$select public.ipam_vlan_lote('42000000-0000-4000-8000-000000000001',100,102,'INVÁLIDO','43000000-0000-4000-8000-000000000002')$$,
  '23503',null,'lote valida equipamento de outro cliente mesmo se as VLANs já existirem');
select throws_ok($$select public.ipam_salvar_subrede('{"cliente_id":"42000000-0000-4000-8000-000000000001","rede_pai_id":"46000000-0000-4000-8000-000000000001","vrf_id":"45000000-0000-4000-8000-000000000001","prefixo":"192.0.2.64/26"}')$$,
  '23514',null,'filho não troca a VRF');
select is((select count(*)::integer from public.ipam_listar('192.0.2.0/24','42000000-0000-4000-8000-000000000001',p_vrf_padrao => true,p_familia => 4,p_status => 'A')),
  1,'busca combina cliente, VRF padrão, família e estado');

select set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from public.ipam_listar('hostname-privado-b')),0,'busca de cliente não vaza registros alheios');
select is((select count(*)::integer from public.ipam_utilizacao('46000000-0000-4000-8000-000000000002')),0,'cliente não consulta utilização alheia');
select throws_ok($$select public.ipam_subdividir('46000000-0000-4000-8000-000000000006',48,1)$$,'42501',null,'cliente não subdivide nem seu próprio bloco');
select throws_ok($$insert into public.subredes(cliente_id,prefixo) values ('42000000-0000-4000-8000-000000000001','203.0.113.0/24')$$,'42501',null,'cliente não escreve diretamente na tabela');
select set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select descricao from public.ipam_listar()),'Raiz B','cliente B só consulta o próprio inventário');
select set_config('request.jwt.claims', '{"sub":"41000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::integer from public.ipam_listar()),0,'conta sem perfil não consulta redes');
set local role anon;
select throws_ok($$select * from public.ipam_listar()$$,'42501',null,'visitante não consulta o IPAM');
reset role;
select * from finish();
rollback;
