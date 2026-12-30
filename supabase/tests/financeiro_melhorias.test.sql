begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

insert into auth.users(id,email) values
 ('14100000-0000-4000-8000-000000000001','erp-staff@example.test'),
 ('14100000-0000-4000-8000-000000000002','erp-customer@example.test');
insert into public.clientes(id,nome_fantasia,cnpj,contato_principal,email) values
 ('24100000-0000-4000-8000-000000000001','Alfa fictícia','24100000000001','Equipe','alfa@example.test'),
 ('24100000-0000-4000-8000-000000000002','Beta sem cadastro de teste','24100000000002','Equipe',''),
 ('24100000-0000-4000-8000-000000000003','Gama fictícia','24100000000003','Equipe','gama@example.test');
insert into public.perfis(id,nome,papel,cliente_id) values
 ('14100000-0000-4000-8000-000000000001','Operador','operador',null),
 ('14100000-0000-4000-8000-000000000002','Cliente','cliente','24100000-0000-4000-8000-000000000001');
insert into public.financeiro_clientes(cliente_id,valor_mensalidade,dia_vencimento,whatsapp_cobranca) values
 ('24100000-0000-4000-8000-000000000001',125.55,10,'+5585999999999'),
 ('24100000-0000-4000-8000-000000000002',31,10,null);
insert into public.pagamentos(id,cliente_id,referencia,valor,data_vencimento,competencia) values
 ('34100000-0000-4000-8000-000000000001','24100000-0000-4000-8000-000000000001','11/2026',125.55,'2026-11-10','2026-11-01'),
 ('34100000-0000-4000-8000-000000000002','24100000-0000-4000-8000-000000000002','12/2026',31.00,'2026-12-10','2026-12-01');
insert into public.equipamentos(id,cliente_id,nome,tipo) values
 ('44100000-0000-4000-8000-000000000001','24100000-0000-4000-8000-000000000003','Roteador fictício','R');
insert into public.contratos(id,cliente_id,data_inicio,data_vencimento) values
 ('54100000-0000-4000-8000-000000000001','24100000-0000-4000-8000-000000000001',current_date-1,current_date+3);
insert into public.chamados(id,cliente_id,titulo,descricao) values
 ('64100000-0000-4000-8000-000000000001','24100000-0000-4000-8000-000000000001','Chamado de teste','Teste de apontamentos.');
insert into public.apontamentos(chamado_id,data,descricao_atividade,tempo_gasto) values
 ('64100000-0000-4000-8000-000000000001','2026-12-26','Consultoria fictícia',1.25),
 ('64100000-0000-4000-8000-000000000001','2027-01-02','Fora do mês',3.00);

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000002","role":"authenticated"}',true);
select throws_ok($$select * from public.financeiro_mp_reservar('24100000-0000-4000-8000-000000000001','34100000-0000-4000-8000-000000000001')$$,'42501',null,'cliente não reserva Pix');
select is_empty($$select * from public.financeiro_painel('2026-12-01')$$,'painel da equipe');
select is_empty($$select * from public.financeiro_historico_lembretes('24100000-0000-4000-8000-000000000001','2026-12-01')$$,'cliente não vê histórico interno');
select throws_ok($$select public.monitoramento_abrir_chamado('44100000-0000-4000-8000-000000000001','aaaa1111cccc2222',now(),'NodeDown')$$,'42501',null,'cliente não chama webhook via RPC');
select set_config('request.jwt.claims','{"sub":"14100000-0000-4000-8000-000000000001","role":"authenticated"}',true);
select is_empty($$select * from public.financeiro_mp_reservar('24100000-0000-4000-8000-000000000002','34100000-0000-4000-8000-000000000002')$$,'somente empresas fictícias');
select set_config('test.ref',(select id::text from public.financeiro_mp_reservar('24100000-0000-4000-8000-000000000001','34100000-0000-4000-8000-000000000001')),true);
select is((select id::text from public.financeiro_mp_reservar('24100000-0000-4000-8000-000000000001','34100000-0000-4000-8000-000000000001')),current_setting('test.ref'),'reserva pode ser repetida sem duplicatas');
select is(public.financeiro_registrar_lembrete('34100000-0000-4000-8000-000000000001','telegram'),false,'canal manual precisa estar cadastrado');
select is(public.financeiro_registrar_lembrete('34100000-0000-4000-8000-000000000001','whatsapp'),true,'registra confirmação manual');
select is(public.financeiro_registrar_lembrete('34100000-0000-4000-8000-000000000001','whatsapp'),false,'evita duplicar confirmação no mesmo dia');
select is((select resultado from public.financeiro_historico_lembretes('24100000-0000-4000-8000-000000000001',date_trunc('month',now() at time zone 'America/Recife')::date)),'informado','distingue relato manual');
select is((select consumidas from public.financeiro_relatorio_horas('2026-12-01','24100000-0000-4000-8000-000000000001')),1.25::numeric,'horas do mês');
select is((select etapa from public.financeiro_renovacoes('24100000-0000-4000-8000-000000000001')),7,'fase de renovação na semana');
select public.financeiro_confirmar_renovacao('54100000-0000-4000-8000-000000000001',current_date+3,7);
select is((select visto from public.financeiro_renovacoes('24100000-0000-4000-8000-000000000001')),true,'reconhece a etapa');
insert into public.financeiro_despesas(descricao,valor,data) values ('Despesa fictícia',25.50,'2026-12-27');

set local role service_role;
select is(public.financeiro_mp_confirmar(current_setting('test.ref')::uuid,'ORD0123456789TEST','PAY0123456789TEST',125.55,'paga','2026-12-31 01:00Z',false),'ignorada','primeiro vínculo exige prova de teste');
select is(public.financeiro_mp_confirmar(current_setting('test.ref')::uuid,'ORD0123456789TEST','PAY0123456789TEST',100,'paga','2026-12-31 01:00Z',true),'divergente','rejeita valor divergente');
select is(public.financeiro_mp_confirmar(current_setting('test.ref')::uuid,'ORD0123456789TEST','PAY0123456789TEST',125.55,'paga','2026-12-31 01:00Z',true),'paga','aceita ordem vinculada');
select is(public.financeiro_mp_confirmar(current_setting('test.ref')::uuid,'ORD0123456789TEST','PAY0123456789TEST',125.55,'paga','2026-12-31 01:00Z',false),'paga','reenvio idempotente');
select is(public.financeiro_mp_confirmar(current_setting('test.ref')::uuid,'ORD0123456789TEST','PAY0123456789TEST',125.55,'pendente','2026-12-30 12:00Z',false),'paga','evento anterior preserva baixa');
select is(public.monitoramento_abrir_chamado('44100000-0000-4000-8000-000000000001','aaaa1111cccc2222',now(),'NodeDown'),true,'alerta cria chamado');
select is(public.monitoramento_abrir_chamado('44100000-0000-4000-8000-000000000001','aaaa1111cccc2222',now(),'NodeDown'),false,'repetição do alerta preserva chamado único');
select is((select cliente_id from public.chamados where equipamento_id='44100000-0000-4000-8000-000000000001'),'24100000-0000-4000-8000-000000000003'::uuid,'alerta pertence à empresa do equipamento');

set local role authenticated;
select is((select recebido_competencia from public.financeiro_painel('2026-11-01')),125.55::numeric,'baixa aparece na competência original');
select is((select recebido_caixa from public.financeiro_painel('2026-12-01')),125.55::numeric,'recebido aparece no mês da baixa');
select is((select saldo_caixa from public.financeiro_painel('2026-12-01')),100.05::numeric,'deduz despesa do caixa');
reset role;
select * from finish();
rollback;
