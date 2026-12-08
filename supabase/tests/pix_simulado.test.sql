begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(28);

update private.pix_simulado_config set habilitado = false;
insert into auth.users (id, email) values
  ('91000000-0000-4000-8000-000000000001', 'equipe-pix@example.test'),
  ('91000000-0000-4000-8000-000000000002', 'cliente-pix@example.test'),
  ('91000000-0000-4000-8000-000000000003', 'outro-pix@example.test');
insert into public.clientes (id, nome_fantasia, cnpj, contato_principal) values
  ('92000000-0000-4000-8000-000000000001', 'Pix A', 'PIXTESTE000101','A'),
  ('92000000-0000-4000-8000-000000000002', 'Pix B', 'PIXTESTE000202','B');
insert into public.perfis (id, nome, papel, cliente_id) values
  ('91000000-0000-4000-8000-000000000001','Equipe','operador',null),
  ('91000000-0000-4000-8000-000000000002','Cliente A','cliente','92000000-0000-4000-8000-000000000001'),
  ('91000000-0000-4000-8000-000000000003','Cliente B','cliente','92000000-0000-4000-8000-000000000002');
insert into public.pagamentos (id, cliente_id, referencia, valor, data_vencimento) values
  ('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Teste A',150.00,'2026-12-12'),
  ('93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000002','Teste B',150.00,'2026-12-12');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is(public.pix_simulado_habilitado(), false, 'simulador desligado');
select throws_ok($$select public.pix_criar_cobranca('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Plano')$$,
  '55000',null,'a desativação cobre o acesso direto à API');
reset role;
update private.pix_simulado_config set habilitado = true;
set local role authenticated;

select throws_ok($$select public.pix_criar_cobranca('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000002','Outro')$$,
  'P0002',null,'lançamento precisa pertencer ao cliente');
select lives_ok($$select public.pix_criar_cobranca('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Mensalidade')$$,
  'equipe gera cobrança');
select set_config('teste.pix_a', (select id::text from public.pix_cobrancas where pagamento_id = '93000000-0000-4000-8000-000000000001'), true);
select set_config('teste.tx_a', (select txid from public.pix_cobrancas where id = current_setting('teste.pix_a')::uuid), true);
select is((select valor from public.pix_cobrancas where id = current_setting('teste.pix_a')::uuid), 150.00::numeric, 'copia valor exato do lançamento');
select is(public.pix_criar_cobranca('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Reenvio'),
  current_setting('teste.pix_a')::uuid, 'reenvio da criação retorna a cobrança atual');
select lives_ok($$select public.pix_criar_cobranca('93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000002','Mensalidade B')$$,
  'cobrança para outro cliente');
select set_config('teste.pix_b', (select id::text from public.pix_cobrancas where pagamento_id = '93000000-0000-4000-8000-000000000002'), true);
select set_config('teste.tx_b', (select txid from public.pix_cobrancas where id = current_setting('teste.pix_b')::uuid), true);
select throws_ok($$select public.pix_confirmar_webhook('pix1',current_setting('teste.tx_a'),150.00)$$, '42501',null,
  'a função do webhook exige credencial de serviço');
select throws_ok($$update public.pix_cobrancas set valor = 0.01 where id = current_setting('teste.pix_a')::uuid$$,
  '42501',null,'equipe não altera cobrança diretamente');

set local role service_role;
select throws_ok($$select public.pix_confirmar_webhook('pix1',current_setting('teste.tx_a'),149.99)$$,
  '22023',null,'rejeita valor divergente');
select is(public.pix_confirmar_webhook('pix1',current_setting('teste.tx_a'),150.00,'2026-12-09T01:00:00Z'),
  true,'aceita a primeira confirmação');
select is(public.pix_confirmar_webhook('pix1',current_setting('teste.tx_a'),150.00),
  false,'reenvio idêntico é idempotente');
select throws_ok($$select public.pix_confirmar_webhook('pix1',current_setting('teste.tx_b'),150.00)$$,
  '23505',null,'reutilização do ID com outra cobrança é conflito');
select is(public.pix_confirmar_webhook('pix2',current_setting('teste.tx_a'),150.00),
  true,'pode registrar outro evento válido sem repetir a baixa');
select is((select data_pagamento from public.pagamentos where id = '93000000-0000-4000-8000-000000000001'),
  '2026-12-08'::date,'a baixa conserva o primeiro dia confirmado no fuso financeiro');
select is((select status::text from public.pagamentos where id = '93000000-0000-4000-8000-000000000001'),'P','lançamento pago');
select is((select status::text from public.pix_cobrancas where id = current_setting('teste.pix_a')::uuid),'paga','cobrança paga');
select is((select count(*)::int from public.pix_eventos where cobranca_id = current_setting('teste.pix_a')::uuid),2,'registra só eventos distintos');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select array_agg(id::text) from public.pix_cobrancas), array[current_setting('teste.pix_a')], 'cliente só lê suas cobranças');
select is((select count(*)::int from public.pix_eventos),0,'cliente não acessa eventos internos');
select throws_ok($$select public.pix_simular_pagamento(current_setting('teste.pix_a')::uuid)$$,
  '42501',null,'cliente não confirma pagamento');

select set_config('request.jwt.claims', '{"sub":"91000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
update public.pagamentos set valor = 160.00 where id = '93000000-0000-4000-8000-000000000002';
select throws_ok($$select public.pix_simular_pagamento(current_setting('teste.pix_b')::uuid)$$, '22023',null,
  'uma cobrança antiga não quita valor alterado');
select lives_ok($$select public.pix_criar_cobranca('93000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000002','Atualizada')$$,
  'uma cobrança alterada pode ser renovada');
select is((select status::text from public.pix_cobrancas where id = current_setting('teste.pix_b')::uuid),'cancelada',
  'renovação preserva a cobrança anterior cancelada');
select set_config('teste.pix_novo', (select id::text from public.pix_cobrancas where pagamento_id = '93000000-0000-4000-8000-000000000002' and status = 'pendente'), true);
select is(public.pix_simular_pagamento(current_setting('teste.pix_novo')::uuid),true,'equipe simula a baixa');
select is(public.pix_simular_pagamento(current_setting('teste.pix_novo')::uuid),false,'repetição manual também é idempotente');

reset role;
update private.pix_simulado_config set habilitado = false;
set local role authenticated;
select is((select count(*)::int from public.pix_cobrancas),0,'desativar também oculta cobranças existentes');
set local role anon;
select throws_ok($$select public.pix_simular_pagamento(current_setting('teste.pix_novo')::uuid)$$,
  '42501',null,'visitante não confirma pagamento');

select * from finish();
rollback;
