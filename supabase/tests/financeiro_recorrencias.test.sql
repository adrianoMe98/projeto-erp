begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

insert into auth.users(id,email) values
  ('13900000-0000-4000-8000-000000000001','equipe-recorrente@example.test'),
  ('13900000-0000-4000-8000-000000000002','cliente-recorrente@example.test');
insert into public.clientes(id, nome_fantasia, cnpj, contato_principal, ativo) values
  ('23900000-0000-4000-8000-000000000001','Empresa recorrente','23900000000001','Contato',true),
  ('23900000-0000-4000-8000-000000000002','Empresa inativa','23900000000002','Contato',false),
  ('23900000-0000-4000-8000-000000000003','Empresa já lançada','23900000000003','Contato',true),
  ('23900000-0000-4000-8000-000000000004','Empresa sem recorrência','23900000000004','Contato',true);
insert into public.perfis(id,nome,papel,cliente_id) values
  ('13900000-0000-4000-8000-000000000001','Equipe','operador',null),
  ('13900000-0000-4000-8000-000000000002','Cliente','cliente','23900000-0000-4000-8000-000000000001');
insert into public.financeiro_clientes (cliente_id, valor_mensalidade, dia_vencimento, recorrencia_inicio, whatsapp_cobranca) values
  ('23900000-0000-4000-8000-000000000001',100.25,31,'2032-01-01','+5585999999999'),
  ('23900000-0000-4000-8000-000000000002',200,31,'2032-01-01',null),
  ('23900000-0000-4000-8000-000000000003',300,31,'2032-01-01',null),
  ('23900000-0000-4000-8000-000000000004',400,31,null,null);
insert into public.pagamentos(cliente_id,referencia,valor,data_vencimento) values
  ('23900000-0000-4000-8000-000000000003','Fevereiro/2032',300,'2032-02-28'),
  ('23900000-0000-4000-8000-000000000001','Vence hoje',10,(now() at time zone 'America/Recife')::date),
  ('23900000-0000-4000-8000-000000000001','Já venceu',10,(now() at time zone 'America/Recife')::date-1);
insert into public.pagamentos(cliente_id,referencia,valor,data_vencimento,data_pagamento,status) values
  ('23900000-0000-4000-8000-000000000001','Baixa',10,'2032-02-01','2032-02-01','P');

select ok(exists (select 1 from cron.job where jobname='erp-financeiro-recorrencias' and active),
  'agendamento diário registrado');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"13900000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.financeiro_carteira), 0, 'cliente não vê a carteira nem telefone de cobrança');
select is((select count(*)::int from public.financeiro_totais_mes('2032-02-01')), 0, 'cliente não vê totais da equipe');
select throws_ok($$select public.financeiro_gerar_recorrencias('2032-02-01')$$,'42501',null,'cliente não gera mensalidades');

select set_config('request.jwt.claims', '{"sub":"13900000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok($$select public.financeiro_gerar_recorrencias('2032-02-05')$$,'22023',null,'exige primeiro dia');
select is(public.financeiro_gerar_recorrencias('2031-12-01','23900000-0000-4000-8000-000000000001'),0,'respeita competência inicial');
select is(public.financeiro_gerar_recorrencias('2032-02-01','23900000-0000-4000-8000-000000000002'),0,'empresa inativa não gera');
select is(public.financeiro_gerar_recorrencias('2032-02-01','23900000-0000-4000-8000-000000000003'),0,'referência legada do mesmo mês evita duplicação');
select is(public.financeiro_gerar_recorrencias('2032-02-01','23900000-0000-4000-8000-000000000004'),0,'recorrência precisa ser iniciada');
select is(public.financeiro_gerar_recorrencias('2032-02-01','23900000-0000-4000-8000-000000000001'),1,'gera para empresa habilitada');
select is(public.financeiro_gerar_recorrencias('2032-02-01','23900000-0000-4000-8000-000000000001'),0,'repetição é idempotente');
select is((select data_vencimento from public.pagamentos where competencia='2032-02-01'
  and cliente_id='23900000-0000-4000-8000-000000000001'),'2032-02-29'::date,'dia 31 ajustado para fevereiro bissexto');
select is((select valor from public.pagamentos where competencia='2032-02-01'
  and cliente_id='23900000-0000-4000-8000-000000000001'),100.25::numeric,'preserva centavos da mensalidade');
select is((select estado from public.financeiro_carteira where referencia='Vence hoje'
  and cliente_id='23900000-0000-4000-8000-000000000001'),'vence_hoje','separa vencimento hoje');
select is((select estado from public.financeiro_carteira where referencia='Já venceu'
  and cliente_id='23900000-0000-4000-8000-000000000001'),'atrasado','atraso é derivado do vencimento');
select is((select estado from public.financeiro_carteira where referencia='Baixa'
  and cliente_id='23900000-0000-4000-8000-000000000001'),'pago','preserva situação paga');
select is((select valor from public.financeiro_totais_mes('2032-02-01','23900000-0000-4000-8000-000000000001')
  where estado='a_vencer'),100.25::numeric,'soma da carteira por situação e cliente');
select is((select whatsapp_cobranca from public.financeiro_carteira where referencia='02/2032'
  and cliente_id='23900000-0000-4000-8000-000000000001'),'+5585999999999','equipe consulta contato autorizado');
select throws_ok($$update public.financeiro_clientes set whatsapp_cobranca='99999'
  where cliente_id='23900000-0000-4000-8000-000000000001'$$,'23514',null,'número exige formato internacional');

reset role;
select * from finish();
rollback;
