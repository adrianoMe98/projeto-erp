begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

insert into auth.users(id, email) values
  ('13600000-0000-4000-8000-000000000001', 'admin-hml@example.test'),
  ('13600000-0000-4000-8000-000000000002', 'operador-hml@example.test'),
  ('13600000-0000-4000-8000-000000000003', 'cliente-hml@example.test'),
  ('13600000-0000-4000-8000-000000000004', 'pendente-hml@example.test');
insert into public.clientes(id, nome_fantasia, cnpj, contato_principal) values
  ('23600000-0000-4000-8000-000000000001', 'Empresa HML', '23600000000001', 'Contato HML');
insert into public.perfis(id, nome, papel, cliente_id) values
  ('13600000-0000-4000-8000-000000000001', 'Admin', 'admin', null),
  ('13600000-0000-4000-8000-000000000002', 'Operador', 'operador', null),
  ('13600000-0000-4000-8000-000000000003', 'Cliente', 'cliente', '23600000-0000-4000-8000-000000000001');

set local role anon;
select ok(public.erp_health(), 'health disponível para a chave pública');
select throws_ok($$select public.erp_usuarios()$$, '42501', null, 'visitante não enumera contas');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"13600000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select ok((select ativo from public.perfis), 'perfil ativo por padrão');
select throws_ok($$select public.erp_usuarios()$$, '42501', null, 'operador não enumera contas');
select throws_ok($$select public.erp_salvar_perfil('13600000-0000-4000-8000-000000000004','Pendente','admin')$$,
  '42501', null, 'operador não atribui papel');
select is((select count(*)::int from public.clientes where cnpj='23600000000001'), 1, 'operador ativo acessa a carteira');

select set_config('request.jwt.claims', '{"sub":"13600000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$select public.erp_usuarios()$$, '42501', null, 'cliente não enumera contas');
select is((select count(*)::int from public.clientes), 1, 'cliente ativo acessa a própria empresa');

select set_config('request.jwt.claims', '{"sub":"13600000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.erp_usuarios('HML@EXAMPLE.TEST')), 4, 'admin busca por e-mail sem diferenciar maiúsculas');
select is((select ativo from public.erp_usuarios('pendente-hml')), null::boolean, 'conta sem vínculo aparece pendente');
select throws_ok($$select public.erp_salvar_perfil('13600000-0000-4000-8000-000000000001','Admin','operador')$$,
  '22023', null, 'admin não remove o próprio nível de acesso');
select throws_ok($$select public.erp_salvar_perfil('13600000-0000-4000-8000-000000000004','Pendente','cliente')$$,
  '23514', null, 'cliente exige o vínculo com uma empresa');
select lives_ok($$select public.erp_salvar_perfil('13600000-0000-4000-8000-000000000004','Pendente','cliente','23600000-0000-4000-8000-000000000001')$$,
  'admin vincula conta existente');
select lives_ok($$select public.erp_salvar_perfil('13600000-0000-4000-8000-000000000002','Operador','operador',null,false)$$,
  'admin desativa operador');
select lives_ok($$select public.erp_salvar_perfil('13600000-0000-4000-8000-000000000003','Cliente','cliente','23600000-0000-4000-8000-000000000001',false)$$,
  'admin desativa cliente');

select set_config('request.jwt.claims', '{"sub":"13600000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.clientes), 0, 'sessão anterior do operador perde acesso direto');
select is((select ativo from public.perfis), false, 'operador ainda consulta o status do próprio perfil');
select set_config('request.jwt.claims', '{"sub":"13600000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from public.clientes), 0, 'sessão anterior do cliente perde acesso direto');
reset role;
select * from finish();
rollback;
