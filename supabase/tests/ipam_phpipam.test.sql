begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(15);

insert into auth.users(id, email) values
 ('7a000000-0000-4000-8000-000000000001', 'admin-ipam@example.test'),
 ('7a000000-0000-4000-8000-000000000002', 'operador-ipam@example.test');
insert into public.clientes(id, nome_fantasia, cnpj, contato_principal) values
 ('7b000000-0000-4000-8000-000000000001', 'Redes A', '00000000090101', 'A'),
 ('7b000000-0000-4000-8000-000000000002', 'Redes B', '00000000090102', 'B');
insert into public.perfis(id, nome, papel) values
 ('7a000000-0000-4000-8000-000000000001', 'Admin', 'admin'),
 ('7a000000-0000-4000-8000-000000000002', 'Operador', 'operador');
insert into public.subredes(cliente_id,prefixo,descricao) values
 ('7b000000-0000-4000-8000-000000000002','192.0.2.0/24','Cadastro da empresa B');
select set_config('test.phpipam_lote', '{
  "vlans":[{"numero":81,"nome":"Exemplo"}],
  "blocos":[{"prefixo":"192.0.2.4/30","descricao":"Enlace","vlan":81},
            {"prefixo":"192.0.2.0/24","descricao":"Agregado","vlan":null},
            {"prefixo":"2001:db8::/64","descricao":"IPv6","vlan":null}],
  "enderecos":[{"prefixo":"192.0.2.4/30","endereco":"192.0.2.5","estado":"R"},
               {"prefixo":"2001:db8::/64","endereco":"2001:db8::8","estado":"A"}]
}', true);
select set_config('test.phpipam_resumo',
 '{"blocosNovos":3,"blocosExistentes":0,"enderecosNovos":2,"enderecosExistentes":0,"vlansNovas":1,"vlansExistentes":0}', true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"7a000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$select public.ipam_importar_phpipam('7b000000-0000-4000-8000-000000000001',
 current_setting('test.phpipam_lote')::jsonb)$$,'42501',null,'operador sem acesso à importação');
select set_config('request.jwt.claims', '{"sub":"7a000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is(public.ipam_importar_phpipam('7b000000-0000-4000-8000-000000000001',
 current_setting('test.phpipam_lote')::jsonb),current_setting('test.phpipam_resumo')::jsonb,'prévia valida o lote');
select is((select count(*)::int from public.subredes where cliente_id='7b000000-0000-4000-8000-000000000001'),0,'prévia desfaz os blocos');
select is((select count(*)::int from public.vlans where cliente_id='7b000000-0000-4000-8000-000000000001'),0,'prévia desfaz as VLANs');
select is((select count(*)::int from public.historico_ipam),0,'prévia desfaz a trilha');
select throws_ok($$select public.ipam_importar_phpipam('7b000000-0000-4000-8000-000000000001',
 current_setting('test.phpipam_lote')::jsonb,true,'{}')$$,'22023',null,'confirmação rejeita uma prévia desatualizada');
select is(public.ipam_importar_phpipam('7b000000-0000-4000-8000-000000000001',
 current_setting('test.phpipam_lote')::jsonb,true,current_setting('test.phpipam_resumo')::jsonb),
 current_setting('test.phpipam_resumo')::jsonb,'confirmação aplica a mesma prévia');
select is((select p.prefixo::text from public.subredes f join public.subredes p on p.id=f.rede_pai_id
 where f.cliente_id='7b000000-0000-4000-8000-000000000001' and f.prefixo='192.0.2.4/30'),
 '192.0.2.0/24','pai é criado antes do filho no mesmo cliente');
select is((select count(*)::int from public.enderecos_ip where cliente_id='7b000000-0000-4000-8000-000000000001'),2,'grava IPv4 e IPv6');
select is((select status::text from public.enderecos_ip where host(endereco)='192.0.2.5'),'R','preserva reserva');
select is((select count(*)::int from public.historico_ipam where usuario_id='7a000000-0000-4000-8000-000000000001'),5,'registra autoria no histórico');
select is((select descricao from public.subredes where cliente_id='7b000000-0000-4000-8000-000000000002'),'Cadastro da empresa B','preserva outro cliente');
select is(public.ipam_importar_phpipam('7b000000-0000-4000-8000-000000000001',current_setting('test.phpipam_lote')::jsonb),
 '{"blocosNovos":0,"blocosExistentes":3,"enderecosNovos":0,"enderecosExistentes":2,"vlansNovas":0,"vlansExistentes":1}'::jsonb,
 'repetir o lote reutiliza registros existentes');
select throws_ok($$select public.ipam_importar_phpipam('7b000000-0000-4000-8000-000000000001',
 '{"vlans":[{"numero":90,"nome":"Temporária"}],"blocos":[{"prefixo":"198.51.100.0/24"}],
   "enderecos":[{"prefixo":"198.51.100.0/24","endereco":"198.51.100.255"}]}'::jsonb)$$,
 '23514',null,'um broadcast rejeita o lote inteiro');
select is((select count(*)::int from public.vlans where numero=90),0,'falha preserva o estado anterior');
select * from finish();
rollback;
