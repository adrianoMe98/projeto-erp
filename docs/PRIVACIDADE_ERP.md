# Inventário inicial de dados do ERP

Levantamento técnico da reescrita Next.js e Supabase, em 22 de dezembro de 2026.
As finalidades abaixo descrevem os fluxos encontrados no código. A identidade
dos agentes de tratamento, a base legal e a retenção precisam ser validadas
para cada operação e instalação. Antes de migrar dados do Django, inclua no
levantamento o legado, os anexos e os backups que serão migrados ou retidos.

| Operação | Finalidade e categorias | Destino e acesso observados |
| --- | --- | --- |
| Acesso e cadastro | Autenticar e vincular contas à empresa. E-mail, nome, papel de acesso e dados de contato. | Supabase Auth e PostgreSQL. E-mails de convite e recuperação vão ao Mailpit na homologação. Em outra instalação, verificar o SMTP configurado e os destinatários. |
| Contratos e financeiro | Manter contratos e lançamentos. O cadastro admite dados do representante, como endereço, CPF e RG, além de minutas, PDFs, referências, valores, vencimentos e baixas. | Banco e Storage privado no Supabase. A equipe gerencia os registros. O portal oferece ao cliente acesso aos próprios lançamentos e documentos previstos para seu perfil. |
| Chamados, horas e redes | Atender solicitações e documentar infraestrutura. Descrições e apontamentos podem identificar pessoas. Equipamentos, endereços e planos de rede podem identificar a infraestrutura do cliente. | Supabase e portal, com políticas de acesso por papel, empresa e operação. Verificar também os arquivos disponibilizados para download. |
| Importação phpIPAM | Transferir a estrutura de rede do cliente. Os campos podem incluir IPs, MACs, hostnames, responsáveis e notas, com possibilidade de identificar pessoas e ativos. | Análise no servidor do ERP, sem persistência dos arquivos enviados. Após confirmação administrativa, os registros e o histórico operacional ficam no PostgreSQL, com consulta pelo escopo do cliente. |
| Pré-cadastro de clientes | Preparar a carteira com nome empresarial e endereço cadastral para vincular redes e concluir o cadastro. | Importação administrativa de lista local. Após confirmação os campos ficam no ERP e o cadastro começa inativo. A equipe completa os identificadores e o contato no fluxo normal. |
| Rascunhos de cobrança | Preparar lembretes com a empresa, referência, valor, vencimento e chave Pix. O telefone autorizado identifica o destinatário. | Ao abrir o link, o telefone e o texto compõem a URL enviada ao WhatsApp ou Telegram. O operador confirma o envio no aplicativo. |
| Bot do Telegram | Vincular uma conversa e agendar lembretes. O ERP usa o identificador do chat, o código temporário e o resultado de cada envio. | O bot conversa com a API do Telegram e transmite o conteúdo do lembrete à conversa privada vinculada. É opcional e começa desligado. O comando `/stop` revoga o vínculo automático. |
| Pix via Mercado Pago em teste | Validar emissão e baixa. O provedor recebe um e-mail e nome de teste fixos, valor e referência opaca. O ERP guarda os identificadores da ordem e da transação, valor, código e estado. | API Orders e webhook em homologação. O ERP limita a funcionalidade a empresas fictícias no Supabase local. |
| Histórico de lembretes | Registrar o canal, lançamento, momento e resultado conhecido. A confirmação manual é uma declaração da equipe. | Acesso da equipe. O histórico apresenta 180 dias. Os registros manuais são removidos após esse prazo e as reservas antigas do bot preservam a deduplicação. |
| Despesas, renovação e horas | Acompanhar saída de caixa, vencimento de contratos e apontamentos. Registra descrição, cliente quando aplicável, valor e data, estado da despesa e ciência da etapa de renovação. | Banco e painel da equipe. Use descrições sem dados pessoais desnecessários. |
| Monitoramento de equipamentos | Abrir um chamado com o identificador do equipamento, nome do alerta, instante inicial e fingerprint, para deduplicação. | Entrada opcional via webhook. O vínculo usa somente equipamentos autorizados e ativos. Anotações e URLs do provedor ficam fora do cadastro. |
| Operação e recuperação | Diagnosticar falhas e restaurar o serviço. Logs podem conter identificadores técnicos. Dumps e cópias de arquivos podem abranger dados de vários clientes. | Contêineres, banco e armazenamento de backups do ambiente. Avaliar acesso, conteúdo, retenção e descarte também para as cópias. |

## Decisões a validar

- Identificar controlador, operador e destinatários por fluxo. Confirmar
  contratos, base legal e canal de atendimento dos titulares. Acertar prazos
  de retenção e descarte para cadastros, documentos, logs, vínculos, histórico
  de avisos e backups. A validade de 30 minutos do código do bot se refere ao
  vínculo. A migration não define uma política geral de retenção de mensagens.
- Nas integrações de mensagens, confirmar os dados estritamente necessários,
  as condições do provedor, a autorização e a revogação por canal. Verificar
  se o compartilhamento caracteriza transferência internacional e, quando
  aplicável, documentar o mecanismo adequado. [Regulamento de transferências da ANPD](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)
- Antes de ativar pagamentos reais, identificar os dados exigidos pelo
  provedor, os papéis, os destinatários e a retenção aplicável. Antes de
  ativar monitoramento, validar a lista autorizada, os campos enviados,
  o acesso ao chamado do cliente e a retenção dos identificadores.
- Na importação phpIPAM, confirme a atribuição do cliente e se descrições,
  responsáveis e notas estão adequados à visibilidade do portal. Defina prazo
  de retenção e descarte das exportações locais com o responsável pelo
  tratamento. Restrinja o acesso aos arquivos e à infraestrutura do cliente.
  [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm)
- Definir como a operação recebe e verifica solicitações de titulares e encaminha
  consulta, correção e eliminação cabível. Considerar os registros que precisam
  ser mantidos por obrigação legal ou contratual. [Direitos dos titulares na ANPD](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados)

O escopo de cada alteração deve refletir o [padrão de governança](GOVERNANCA.md).
Para testar os lembretes, use [o guia de configuração](INTEGRACAO_PIX_WHATSAPP.md)
em homologação com dados e destinatários de teste.
