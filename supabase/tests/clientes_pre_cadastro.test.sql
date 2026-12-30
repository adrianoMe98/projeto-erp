begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(10);

insert into auth.users(id, email) values
 ('7c000000-0000-4000-8000-000000000001', 'admin-pre-cadastro@example.test'),
 ('7c000000-0000-4000-8000-000000000002', 'operador-pre-cadastro@example.test');
insert into public.perfis(id, nome, papel) values
 ('7c000000-0000-4000-8000-000000000001', 'Admin', 'admin'),
 ('7c000000-0000-4000-8000-000000000002', 'Operador', 'operador');
insert into public.clientes(nome_fantasia, cnpj, contato_principal, endereco)
 values ('Empresa existente', '00000000090201', 'Contato A', 'Endereço cadastrado');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"7c000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$select public.erp_pre_cadastrar_clientes('[{"nome_fantasia":"Empresa nova","endereco":"Endereço de teste"}]')$$,
 '42501', null, 'operador sem acesso à importação de clientes');
select throws_ok($$insert into public.clientes(nome_fantasia, contato_principal, ativo) values ('Rascunho manual','',false)$$,
 '42501', null, 'cadastro incompleto pela API comum é rejeitado');
select set_config('request.jwt.claims', '{"sub":"7c000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is(public.erp_pre_cadastrar_clientes('[
 {"nome_fantasia":"Empresa nova","endereco":"Endereço de teste"},
 {"nome_fantasia":"Empresa existente","endereco":"Endereço diferente"}
]'), '{"inseridos":1,"existentes":1}'::jsonb, 'importação cria só o cliente novo');
select ok((select cnpj is null and contato_principal = '' and not ativo
 from public.clientes where nome_fantasia = 'Empresa nova'), 'pré-cadastro fica inativo e incompleto');
select is((select endereco from public.clientes where nome_fantasia = 'Empresa nova'), 'Endereço de teste', 'endereço fica no cadastro');
select is((select endereco from public.clientes where nome_fantasia = 'Empresa existente'), 'Endereço cadastrado', 'repetição preserva cadastro existente');
select is(public.erp_pre_cadastrar_clientes('[{"nome_fantasia":" empresa nova ","endereco":"Outro"}]'),
 '{"inseridos":0,"existentes":1}'::jsonb, 'nome normalizado torna a importação idempotente');
select throws_ok($$update public.clientes set cnpj='00000000090202', ativo=true where nome_fantasia='Empresa nova'$$,
 '23514',null,'cadastro incompleto não pode ser ativado');
select lives_ok($$update public.clientes set cnpj='00000000090202', contato_principal='Contato B', ativo=true
 where nome_fantasia='Empresa nova'$$, 'cadastro pode ser completado no fluxo existente');
select ok((select ativo and endereco='Endereço de teste' from public.clientes where nome_fantasia='Empresa nova'),
 'completar os dados preserva o endereço importado');
select * from finish();
rollback;
