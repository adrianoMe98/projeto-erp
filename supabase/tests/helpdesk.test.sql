begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(32);

insert into auth.users(id, email) values
  ('31000000-0000-4000-8000-000000000001', 'helpdesk-equipe@example.test'),
  ('31000000-0000-4000-8000-000000000002', 'helpdesk-cliente-a@example.test'),
  ('31000000-0000-4000-8000-000000000003', 'helpdesk-cliente-b@example.test'),
  ('31000000-0000-4000-8000-000000000004', 'helpdesk-pendente@example.test');
insert into public.clientes(id, nome_fantasia, cnpj, contato_principal, franquia_horas) values
  ('32000000-0000-4000-8000-000000000001', 'Helpdesk A', 'TESTEHD0000101', 'Contato A', 10),
  ('32000000-0000-4000-8000-000000000002', 'Helpdesk B', 'TESTEHD0000202', 'Contato B', 2);
insert into public.perfis(id, nome, papel, cliente_id) values
  ('31000000-0000-4000-8000-000000000001', 'Equipe', 'operador', null),
  ('31000000-0000-4000-8000-000000000002', 'Cliente A', 'cliente', '32000000-0000-4000-8000-000000000001'),
  ('31000000-0000-4000-8000-000000000003', 'Cliente B', 'cliente', '32000000-0000-4000-8000-000000000002');
insert into public.equipamentos(id, cliente_id, nome, tipo) values
  ('33000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'Roteador A', 'R'),
  ('33000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000002', 'Switch B', 'S');
insert into public.chamados(id, cliente_id, titulo, descricao) values
  ('34000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'Chamado A', 'Descrição suficiente'),
  ('34000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000002', 'Chamado B', 'Descrição suficiente');
insert into public.apontamentos(chamado_id, data, descricao_atividade, tempo_gasto) values
  ('34000000-0000-4000-8000-000000000001', '2024-11-30', 'Hora de novembro', 1.50),
  ('34000000-0000-4000-8000-000000000001', '2024-12-01', 'Hora de dezembro', 12.25),
  ('34000000-0000-4000-8000-000000000002', '2024-12-01', 'Hora de outra empresa', 0.35);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"31000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.chamados), 1, 'cliente A vê somente seus chamados');
select lives_ok($$insert into public.chamados(cliente_id,titulo,descricao) values
  ('32000000-0000-4000-8000-000000000001','Chamado do portal','Descrição suficiente')$$,
  'cliente abre chamado para sua empresa');
select is((select status::text from public.chamados where titulo = 'Chamado do portal'), 'A', 'abertura começa em A');
select throws_ok($$insert into public.chamados(cliente_id,titulo,descricao) values
  ('32000000-0000-4000-8000-000000000001','Oi','Descrição suficiente')$$,
  '23514', null, 'banco rejeita título curto');
select throws_ok($$insert into public.chamados(cliente_id,titulo,descricao) values
  ('32000000-0000-4000-8000-000000000002','Chamado alheio','Descrição suficiente')$$,
  '42501', null, 'cliente não abre chamado para outra empresa');
select throws_ok($$insert into public.chamados(cliente_id,titulo,descricao,equipamento_id) values
  ('32000000-0000-4000-8000-000000000001','Vínculo indevido','Descrição suficiente','33000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'cliente não vincula equipamento ao abrir');
with alterados as (update public.chamados set status = 'C' returning 1)
select is((select count(*)::int from alterados), 0, 'cliente não muda o estado do próprio chamado');
select is((select count(*)::int from public.apontamentos), 0, 'cliente não lê notas internas dos apontamentos');
select throws_ok($$ insert into public.apontamentos(chamado_id,descricao_atividade,tempo_gasto)
  values ('34000000-0000-4000-8000-000000000001','Entrada indevida',1) $$,
  '42501', null, 'cliente não registra horas');
select is((select saldo from public.saldo_horas('32000000-0000-4000-8000-000000000001', '2024-12-01 02:59:59+00')),
  8.50::numeric, '02:59 UTC ainda conta novembro em Recife');
select is((select saldo from public.saldo_horas('32000000-0000-4000-8000-000000000001', '2024-12-01 03:00:00+00')),
  -2.25::numeric, '03:00 UTC conta dezembro e permite saldo negativo');
select throws_ok($$select * from public.saldo_horas('32000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'cliente não consulta o saldo de outra empresa');

select set_config('request.jwt.claims', '{"sub":"31000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select titulo from public.chamados), 'Chamado B', 'cliente B tem domínio de leitura próprio');
select is((select saldo from public.saldo_horas('32000000-0000-4000-8000-000000000002', '2024-12-05 12:00:00+00')),
  1.65::numeric, 'agregado inclui somente as horas da empresa B');
select set_config('request.jwt.claims', '{"sub":"31000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::int from public.chamados), 0, 'conta sem perfil não lê chamados');
select throws_ok($$insert into public.chamados(cliente_id,titulo,descricao) values
  ('32000000-0000-4000-8000-000000000001','Sem permissão','Descrição suficiente')$$,
  '42501', null, 'conta sem perfil não abre chamados');

select set_config('request.jwt.claims', '{"sub":"31000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.chamados where id::text like '34000000-%'), 2, 'operador consulta as duas empresas');
select throws_ok($$ update public.chamados set equipamento_id = '33000000-0000-4000-8000-000000000002'
  where id = '34000000-0000-4000-8000-000000000001' $$, '23503', null, 'vínculo cruzado é rejeitado pelo PostgreSQL');
select lives_ok($$ update public.chamados set equipamento_id = '33000000-0000-4000-8000-000000000001', status = 'E'
  where id = '34000000-0000-4000-8000-000000000001' $$, 'operador inicia e vincula equipamento da empresa');
select ok((select hora_inicio_cronometro is not null from public.chamados where id = '34000000-0000-4000-8000-000000000001'),
  'cronômetro em andamento tem horário de início');
select throws_ok($$update public.chamados set tempo_acumulado_segundos = 3600$$,
  '42501', null, 'dados do cronômetro são controlados pelo banco');
select throws_ok($$ insert into public.apontamentos(chamado_id,descricao_atividade,tempo_gasto)
  values ('34000000-0000-4000-8000-000000000001','Tempo inválido',0) $$,
  '23514', null, 'operador não registra tempo inferior a 0,01');
select lives_ok($$ insert into public.apontamentos(chamado_id,descricao_atividade,tempo_gasto)
  values ('34000000-0000-4000-8000-000000000001','Registro manual',0.25) $$,
  'operador registra um apontamento manual decimal');

reset role;
update public.chamados set hora_inicio_cronometro = clock_timestamp() - interval '36 minutes'
where id = '34000000-0000-4000-8000-000000000001';
set local role authenticated;
update public.chamados set status = 'G' where id = '34000000-0000-4000-8000-000000000001';
select ok((select hora_inicio_cronometro is null and tempo_acumulado_segundos >= 2160
  from public.chamados where id = '34000000-0000-4000-8000-000000000001'), 'pausa acumula segundos e desativa o relógio');
update public.chamados set status = 'E' where id = '34000000-0000-4000-8000-000000000001';
reset role;
update public.chamados set hora_inicio_cronometro = clock_timestamp() - interval '24 minutes'
where id = '34000000-0000-4000-8000-000000000001';
set local role authenticated;
update public.chamados set status = 'C' where id = '34000000-0000-4000-8000-000000000001';
update public.chamados set status = 'C' where id = '34000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.apontamentos where chamado_id = '34000000-0000-4000-8000-000000000001' and origem = 'cronometro'),
  1, 'repetir conclusão mantém um único apontamento automático');
select is((select tempo_gasto from public.apontamentos where chamado_id = '34000000-0000-4000-8000-000000000001' and origem = 'cronometro'),
  1.00::numeric, 'conclusão lança a soma da pausa e da retomada em horas decimais');
select ok((select hora_inicio_cronometro is null and tempo_acumulado_segundos = 0
  from public.chamados where id = '34000000-0000-4000-8000-000000000001'), 'conclusão zera o cronômetro');
update public.chamados set status = 'E' where id = '34000000-0000-4000-8000-000000000001';
reset role;
update public.chamados set hora_inicio_cronometro = clock_timestamp() - interval '1 hour'
where id = '34000000-0000-4000-8000-000000000001';
set local role authenticated;
update public.chamados set status = 'X' where id = '34000000-0000-4000-8000-000000000001';
select ok((select hora_inicio_cronometro is null and tempo_acumulado_segundos = 0
  from public.chamados where id = '34000000-0000-4000-8000-000000000001'), 'cancelamento descarta o tempo em aberto');
select is((select count(*)::int from public.apontamentos where chamado_id = '34000000-0000-4000-8000-000000000001' and origem = 'cronometro'),
  1, 'cancelamento preserva o apontamento já fechado sem lançar outro');
select is((select count(*)::int from public.apontamentos where chamado_id = '34000000-0000-4000-8000-000000000001' and descricao_atividade = 'Registro manual'),
  1, 'cancelamento preserva o lançamento manual');

set local role anon;
select throws_ok($$select * from public.chamados$$, '42501', null, 'visitante não consulta chamados');
select throws_ok($$select * from public.saldo_horas('32000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'visitante não executa a consulta de saldo');
reset role;
select * from finish();
rollback;
