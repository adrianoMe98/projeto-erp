begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(35);

insert into auth.users(id, email) values
  ('51000000-0000-4000-8000-000000000001','fin-equipe@example.test'),
  ('51000000-0000-4000-8000-000000000002','fin-a@example.test'),
  ('51000000-0000-4000-8000-000000000003','fin-b@example.test'),
  ('51000000-0000-4000-8000-000000000004','fin-pendente@example.test');
insert into public.clientes(id, nome_fantasia, cnpj, contato_principal) values
  ('52000000-0000-4000-8000-000000000001','Financeiro A','FINTEST0000101','Pessoa A'),
  ('52000000-0000-4000-8000-000000000002','Financeiro B','FINTEST0000202','Pessoa B');
insert into public.perfis(id, nome, papel, cliente_id) values
  ('51000000-0000-4000-8000-000000000001','Operador','operador',null),
  ('51000000-0000-4000-8000-000000000002','Cliente A','cliente','52000000-0000-4000-8000-000000000001'),
  ('51000000-0000-4000-8000-000000000003','Cliente B','cliente','52000000-0000-4000-8000-000000000002');
insert into public.financeiro_clientes(cliente_id, valor_mensalidade, dia_vencimento, forma_pagamento, observacoes) values
  ('52000000-0000-4000-8000-000000000001',1234.56,31,'BOL','Nota interna A'),
  ('52000000-0000-4000-8000-000000000002',250,10,'PIX','Nota interna B');
insert into public.dados_contratuais(cliente_id, endereco, rg, cpf) values
  ('52000000-0000-4000-8000-000000000001','Endereço teste A','RG-teste-A','CPF-teste-A'),
  ('52000000-0000-4000-8000-000000000002','Endereço teste B','RG-teste-B','CPF-teste-B');
insert into public.modelos_contrato(id, nome, texto_base) values
  ('53000000-0000-4000-8000-000000000001','Modelo de contrato de teste',
  '<p>{{ cliente.nome_fantasia }} {{ cliente.cpf }} R$ {{ financeiro.valor_mensalidade }} {{ financeiro.observacoes }}</p>');
insert into public.pagamentos(cliente_id, referencia, valor, data_vencimento, data_pagamento, status) values
  ('52000000-0000-4000-8000-000000000001','Mensalidade teste',1234.56,'2028-03-31',null,'A'),
  ('52000000-0000-4000-8000-000000000002','Mensalidade teste',250,'2028-03-10','2028-03-09','P');
insert into public.contratos(id, cliente_id, modelo_id, data_inicio, data_vencimento, ativo, arquivo_pdf, arquivo_nome) values
  ('54000000-0000-4000-8000-000000000001','52000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','2028-02-29',null,true,null,null),
  ('54000000-0000-4000-8000-000000000002','52000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','2028-05-01','2030-04-30',true,
   '52000000-0000-4000-8000-000000000001/54000000-0000-4000-8000-000000000002/55000000-0000-4000-8000-000000000001.pdf','assinatura-a.pdf'),
  ('54000000-0000-4000-8000-000000000003','52000000-0000-4000-8000-000000000001','53000000-0000-4000-8000-000000000001','2028-05-01',null,false,null,null),
  ('54000000-0000-4000-8000-000000000004','52000000-0000-4000-8000-000000000002','53000000-0000-4000-8000-000000000001','2028-05-01',null,true,
   '52000000-0000-4000-8000-000000000002/54000000-0000-4000-8000-000000000004/55000000-0000-4000-8000-000000000002.pdf','assinatura-b.pdf');
insert into storage.objects(bucket_id, name) values
  ('contratos-assinados','52000000-0000-4000-8000-000000000001/54000000-0000-4000-8000-000000000002/55000000-0000-4000-8000-000000000001.pdf'),
  ('contratos-assinados','52000000-0000-4000-8000-000000000002/54000000-0000-4000-8000-000000000004/55000000-0000-4000-8000-000000000002.pdf'),
  ('contratos-assinados','52000000-0000-4000-8000-000000000001/54000000-0000-4000-8000-000000000002/55000000-0000-4000-8000-000000000003.pdf');

select is((select public from storage.buckets where id = 'contratos-assinados'), false, 'bucket de contratos é privado');
select is((select file_size_limit from storage.buckets where id = 'contratos-assinados'), 10485760::bigint, 'bucket limita anexos a 10 MiB');
select is((select allowed_mime_types from storage.buckets where id = 'contratos-assinados'), array['application/pdf']::text[], 'bucket aceita apenas PDF');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select data_vencimento from public.contratos where id = '54000000-0000-4000-8000-000000000001'), '2029-02-28'::date,
  'vigência padrão ajusta 29 de fevereiro no ano seguinte');
select is((select data_vencimento from public.contratos where id = '54000000-0000-4000-8000-000000000002'), '2030-04-30'::date, 'vigência explícita é preservada');
select throws_ok($$update public.contratos set data_vencimento = '2027-02-28' where id = '54000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'banco rejeita vencimento anterior ao início');
select lives_ok($$update public.contratos set data_inicio = '2032-02-29', data_vencimento = null where id = '54000000-0000-4000-8000-000000000001'$$,
  'equipe pode recalcular vencimento padrão');
select is((select data_vencimento from public.contratos where id = '54000000-0000-4000-8000-000000000001'), '2033-02-28'::date, 'recálculo aplica a regra de bissexto');
select throws_ok($$update public.financeiro_clientes set valor_mensalidade = 0 where cliente_id = '52000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'mensalidade deve ser positiva');
select throws_ok($$update public.financeiro_clientes set dia_vencimento = 32 where cliente_id = '52000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'dia de vencimento deve estar entre 1 e 31');
select throws_ok($$insert into public.pagamentos(cliente_id, referencia, valor, data_vencimento) values
  ('52000000-0000-4000-8000-000000000001','Mensalidade teste',100,'2028-03-31')$$, '23505', null, 'referência não se repete para o mesmo cliente');
select throws_ok($$update public.pagamentos set status = 'P' where cliente_id = '52000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'pagamento pago exige data');
select throws_ok($$update public.pagamentos set data_pagamento = '2028-03-31' where cliente_id = '52000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'pagamento em aberto não tem data de baixa');
select lives_ok($$update public.pagamentos set status = 'P', data_pagamento = '2028-03-31'
  where cliente_id = '52000000-0000-4000-8000-000000000001'$$, 'equipe registra baixa manual');
select is((select valor from public.pagamentos where cliente_id = '52000000-0000-4000-8000-000000000001'),
  1234.56::numeric, 'baixa conserva o valor decimal');
select throws_ok($$update public.contratos set arquivo_pdf = null where id = '54000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'API de equipe não altera o vínculo do PDF diretamente');
select throws_ok($$insert into storage.objects(bucket_id, name) values ('contratos-assinados','envio-direto.pdf')$$,
  '42501', null, 'envio direto pelo usuário de equipe é rejeitado pelo Storage');

select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from public.financeiro_clientes),0,'cliente não lê notas internas do perfil');
select is((select count(*)::integer from public.dados_contratuais),0,'cliente não consulta cadastro do representante diretamente');
select is((select count(*)::integer from public.modelos_contrato),0,'cliente não consulta biblioteca de modelos diretamente');
select is((select valor_mensalidade from public.financeiro_resumo('52000000-0000-4000-8000-000000000001')),1234.56::numeric,'cliente lê a mensalidade da própria empresa');
select is((select count(*)::integer from public.financeiro_resumo('52000000-0000-4000-8000-000000000002')),0,'cliente não lê o perfil financeiro alheio');
select is((select count(*)::integer from public.pagamentos),1,'cliente consulta somente seus lançamentos');
select throws_ok($$insert into public.pagamentos(cliente_id, referencia, valor, data_vencimento) values
  ('52000000-0000-4000-8000-000000000001','Pedido indevido',1,'2028-01-01')$$,'42501',null,'cliente não cria lançamento');
select is((select count(*)::integer from public.contratos_listar('52000000-0000-4000-8000-000000000001')),2,'cliente lista somente seus contratos ativos');
select is((select count(*)::integer from public.contratos_listar('52000000-0000-4000-8000-000000000002')),0,'cliente não lista contratos alheios');
select is((select valores->>'cliente.cpf' from public.contrato_minuta('54000000-0000-4000-8000-000000000001')),
  'CPF-teste-A','a minuta contém o campo do representante explicitamente referenciado');
select ok((select not (valores ? 'cliente.rg') and not (valores ? 'financeiro.observacoes') from public.contrato_minuta('54000000-0000-4000-8000-000000000001')),
  'a minuta omite campos não referenciados e notas internas');
select is((select count(*)::integer from public.contrato_minuta('54000000-0000-4000-8000-000000000002')),0,'contrato assinado não oferece minuta ao cliente');
select is((select count(*)::integer from public.contrato_minuta('54000000-0000-4000-8000-000000000003')),0,'contrato inativo não oferece minuta ao cliente');
select is((select count(*)::integer from storage.objects where bucket_id = 'contratos-assinados'),1,'cliente só lê o PDF atual e próprio');

select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from public.contrato_minuta('54000000-0000-4000-8000-000000000001')),0,'cliente B não lê minuta de A');
select is((select count(*)::integer from storage.objects where bucket_id = 'contratos-assinados' and name like '52000000-0000-4000-8000-000000000001/%'),
  0,'cliente B não lê os PDFs de A');
select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::integer from public.contratos),0,'conta sem perfil não lê contratos');
set local role anon;
select throws_ok($$select * from public.financeiro_resumo('52000000-0000-4000-8000-000000000001')$$,'42501',null,'visitante não consulta dados financeiros');
reset role;
select * from finish();
rollback;
