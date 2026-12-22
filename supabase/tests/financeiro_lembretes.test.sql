begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(25);

insert into auth.users(id,email) values
  ('14000000-0000-4000-8000-000000000001','lembrete-admin@example.test'),
  ('14000000-0000-4000-8000-000000000002','lembrete-cliente@example.test'),
  ('14000000-0000-4000-8000-000000000003','lembrete-equipe@example.test');
insert into public.clientes(id, nome_fantasia, cnpj, contato_principal) values
  ('24000000-0000-4000-8000-000000000001','Empresa lembretes','24000000000001','Contato');
insert into public.perfis(id,nome,papel,cliente_id) values
  ('14000000-0000-4000-8000-000000000001','Admin','admin',null),
  ('14000000-0000-4000-8000-000000000002','Cliente','cliente','24000000-0000-4000-8000-000000000001'),
  ('14000000-0000-4000-8000-000000000003','Equipe','operador',null);
insert into public.financeiro_clientes(cliente_id, valor_mensalidade, dia_vencimento, recorrencia_inicio, telegram_cobranca)
  values('24000000-0000-4000-8000-000000000001',123.45,10,'2032-01-01','+5585999999999');
insert into public.pagamentos(id, cliente_id, referencia, valor, data_vencimento, competencia) values
  ('34000000-0000-4000-8000-000000000001','24000000-0000-4000-8000-000000000001','01/2032',123.45,'2032-01-10','2032-01-01'),
  ('34000000-0000-4000-8000-000000000002','24000000-0000-4000-8000-000000000001','Avulso',123.45,'2032-01-10',null);

set local role service_role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('test.codigo',public.telegram_comando(999991,'start'),true);
reset role;
insert into private.telegram_codigos(chat_id, codigo, expira_em)
  values(999992,'44000000-0000-4000-8000-000000000001',now() - interval '1 hour');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select throws_ok($$select public.financeiro_salvar_pix('12345678901')$$,'23514',null,'não publica CPF');
select lives_ok($$select public.financeiro_salvar_pix('teste@example.test')$$,'admin cadastra chave');
select is(public.financeiro_chave_pix(),'teste@example.test','equipe consulta chave');
select throws_ok($$select public.financeiro_agendar_telegram('24000000-0000-4000-8000-000000000001',3,'44000000-0000-4000-8000-000000000001')$$,'22023',null,'recusa código expirado');
select lives_ok($$select public.financeiro_agendar_telegram('24000000-0000-4000-8000-000000000001',2,current_setting('test.codigo')::uuid)$$,'vincula pelo código');
select throws_ok($$select public.financeiro_agendar_telegram('24000000-0000-4000-8000-000000000001',2,current_setting('test.codigo')::uuid)$$,'22023',null,'código só funciona uma vez');
select is(public.financeiro_avisos_telegram('24000000-0000-4000-8000-000000000001'),2,'dois avisos');
select set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
select throws_ok($$select public.financeiro_salvar_pix('operador@example.test')$$,'42501',null,'operador não troca chave');
select throws_ok($$select public.financeiro_agendar_telegram('24000000-0000-4000-8000-000000000001',0)$$,'42501',null,'operador não altera vínculo');
select set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select is(public.financeiro_chave_pix(),null,'cliente não lê configuração');
select is_empty($$select * from public.financeiro_lembretes(array['34000000-0000-4000-8000-000000000001']::uuid[])$$,'cliente não consulta contatos');
select throws_ok($$select public.telegram_comando(123,'start')$$,'42501',null,'cliente não simula o bot');
select throws_ok($$select public.telegram_reservar()$$,'42501',null,'sessão comum não reserva envios');

reset role;
select is_empty($$select * from private.telegram_reservar('2032-01-07 09:00')$$,'dois avisos excluem antecipação');
select set_config('request.jwt.claims','{"sub":"14000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select public.financeiro_agendar_telegram('24000000-0000-4000-8000-000000000001',3);
select is_empty($$select * from private.telegram_reservar('2032-01-07 08:59')$$,'sem envio fora de horário');
select is((select valor from private.telegram_reservar('2032-01-07 09:00')),123.45::numeric,'aviso antecipado preserva centavos');
select is_empty($$select * from private.telegram_reservar('2032-01-07 12:00')$$,'reserva bloqueia repetição');
select public.telegram_finalizar(id,'aceito') from private.telegram_envios where pagamento_id='34000000-0000-4000-8000-000000000001';
select is((select resultado from public.financeiro_lembretes(array['34000000-0000-4000-8000-000000000001']::uuid[])),'aceito','equipe consulta o resultado');
select is((select chat_id from private.telegram_reservar('2032-01-10 09:00')),'999991','dia do vencimento');
select is_empty($$select * from private.telegram_reservar('2032-01-10 10:00')$$,'lançamento avulso não gera envio');
update public.pagamentos set status='P',data_pagamento='2032-01-10' where id='34000000-0000-4000-8000-000000000001';
select is_empty($$select * from private.telegram_reservar('2032-01-13 10:00')$$,'baixa cancela próximos envios');
update public.pagamentos set status='A',data_pagamento=null where id='34000000-0000-4000-8000-000000000001';
update public.clientes set ativo=false where id='24000000-0000-4000-8000-000000000001';
select is_empty($$select * from private.telegram_reservar('2032-01-13 10:00')$$,'empresa inativa não recebe');
update public.clientes set ativo=true where id='24000000-0000-4000-8000-000000000001';
select is((select etapa from private.telegram_reservar('2032-01-13 10:00')),3,'lembrete após vencimento');
select is(public.telegram_comando(999991,'stop'),'cancelado','cliente cancela pelo bot');
select is(public.financeiro_avisos_telegram('24000000-0000-4000-8000-000000000001'),null,'vínculo removido');
select * from finish();
rollback;
