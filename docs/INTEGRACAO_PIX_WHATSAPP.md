# Cobranças mensais, Pix e WhatsApp

Em **Financeiro → Cobranças mensais**, filtre por competência, empresa e
situação. A carteira mostra valores pagos, a vencer, com vencimento no
dia e em atraso. O atraso é calculado pela data no fuso `America/Recife`;
a baixa usa o estado e a data de pagamento registrados no ERP.

No perfil financeiro de cada empresa, informe mensalidade, dia de vencimento
e primeira competência automática. A rotina diária gera a competência
vigente para clientes ativos. **Gerar mensalidades** permite rodar o mesmo
processo para a competência e a empresa selecionadas, inclusive para
recuperar uma competência anterior. Um vencimento no dia 31 é ajustado
para o último dia quando o mês for mais curto. Uma segunda execução
preserva os lançamentos já gerados. A recorrência começa ao preencher a
primeira competência e pausa ao limpar esse campo.

## Pix Cobrança

Emita um Pix dinâmico por lançamento com valor, vencimento e identificador
do provedor. A opção padronizada para vencimento é a API Pix `cobv`; alguns
provedores oferecem endpoints equivalentes. O ERP deve armazenar o
vínculo entre o lançamento e a cobrança externa, exibir QR Code e Pix
Copia e Cola e baixar o lançamento quando o provedor confirmar a
liquidação. [Pix Cobrança no Banco Central](https://www.bcb.gov.br/estabilidadefinanceira/pix-cobranca)

| Provedor | Produto documentado |
| --- | --- |
| Inter Empresas | Pix com vencimento e webhook. Requer conta ativa no Inter Empresas. [Portal Inter](https://developers.inter.co/docs/introducao/nossas-apis) |
| Banco do Brasil | API Pix com `cob`, `cobv` e webhook. [Portal BB](https://apoio.developers.bb.com.br/apis/28?topico=19605700&versaoApi=2) |
| Efí Bank | Cobrança Pix, homologação e webhook autenticado por mTLS. [API Efí](https://dev.efipay.com.br/docs/api-pix/webhooks/) |
| Asaas | PSP com QR, Pix Copia e Cola, assinatura e eventos de pagamento. [API Asaas](https://docs.asaas.com/reference/obter-qr-code-para-pagamentos-via-pix) |

A escolha depende da conta recebedora, do produto habilitado e das
condições comerciais. Homologue o provedor selecionado com credenciais
de teste. Use uma URL HTTPS pública para o webhook e a autenticação
exigida pelo provedor. Valide identificador, conta recebedora e valor no
retorno e faça consulta periódica de conciliação para recuperar
notificações perdidas. A baixa deve ser idempotente em caso de reenvio.
O Pix Automático é uma opção para débito recorrente após autorização do
pagador. [Manual do Banco Central](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf#page=39)

## WhatsApp

Cadastre no perfil financeiro o número internacional que autorizou receber
cobranças. Na carteira, **Abrir WhatsApp** prepara o texto com referência,
valor e vencimento para revisão e envio manual. Se
`ERP_PIX_CHAVE_RECEBIMENTO` estiver configurada no ambiente do servidor,
a chave é incluída nas cobranças do perfil com forma Pix. Pagamentos
já baixados e empresas inativas ficam sem ação de lembrete.

Para automatizar, vincule um número do WhatsApp Business à Cloud API,
cadastre modelos de utilidade para emissão, vencimento e atraso e
registre a entrega pelo webhook da Meta. Pergunte ao cliente se deseja
receber cobranças nesse canal e registre a autorização no cadastro.
Para o cliente que paga no próprio celular, use Pix Copia e Cola ou um
link HTTPS de pagamento junto do QR. [Plataforma WhatsApp Business](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/)
[Política de mensagens do WhatsApp](https://whatsappbusiness.com/policy/)

A chave Pix é uma alternativa manual. Para conciliação por cliente e
competência, use o identificador individual da cobrança dinâmica.
