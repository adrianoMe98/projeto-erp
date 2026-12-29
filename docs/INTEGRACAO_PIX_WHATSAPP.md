# Cobranças mensais, Pix, WhatsApp e Telegram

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

## Lembretes com chave Pix

Antes de habilitar um canal com clientes reais, confira as decisões pendentes
no [inventário de dados](PRIVACIDADE_ERP.md#decisões-a-validar) e registre a
autorização conforme o [padrão do projeto](GOVERNANCA.md).

1. Como administrador, abra **Financeiro → Cobranças mensais → Cadastrar chave Pix**.
   Informe duas vezes uma chave já registrada no banco. Prefira a aleatória.
   Também são aceitos e-mail e telefone com código do país, por exemplo
   `+5585999999999`. A validação é de formato. Confira a titularidade no banco.
   A chave é comum a todos os clientes Pix. O cadastro dispensa informar o CPF.
2. Abra o perfil financeiro do cliente. Selecione **Pix** e informe o telefone
   internacional autorizado em cada canal desejado. Apague o telefone ao retirar
   a autorização. Para agendar a geração mensal, defina a primeira competência.
3. Em **Cobranças mensais**, localize o lançamento e use **Revisar lembrete**.
   Confira referência, valor, vencimento e chave. Escolha **Abrir WhatsApp** ou
   **Abrir Telegram**. Confirme o destinatário e toque em enviar no aplicativo.
   O telefone deve permitir a [localização no Telegram](https://core.telegram.org/api/links#phone-number-links).
   O link contém o texto da mensagem. Evite compartilhá-lo ou salvá-lo em dispositivos públicos.
4. Depois de conferir o extrato bancário, use **Editar lançamento** para registrar
   a baixa e a data de pagamento. O ERP deixa de oferecer lembretes para esse
   lançamento. O simulador Pix é separado e não confirma transferências reais.

Abrir um aplicativo prepara um rascunho. O ERP desconhece o resultado do
envio manual. Confira o último aviso do bot antes de repetir o contato.
Boletos e transferências usam rascunhos sem chave. Se a chave estiver ausente
ou inválida, os lembretes Pix ficam pausados. Um valor não vazio de
`ERP_PIX_CHAVE_RECEBIMENTO` no servidor prevalece sobre a chave cadastrada
e bloqueia sua edição pela tela.

A [política do WhatsApp Business](https://whatsappbusiness.com/pt-br/policy/)
exige autorização de contato e restringe o compartilhamento de documentos.
A integração atual abre o aplicativo. Para iniciar conversas pela Cloud API
seria preciso configurar um número, modelos aprovados e a cobrança pela Meta.

## Agendar pelo Telegram

O envio automático é opcional e começa desligado. O ERP usa um bot dedicado
com [getUpdates e sendMessage](https://core.telegram.org/bots/api).
A instalação local precisa de acesso de saída a `api.telegram.org`. Use uma
única instância do ERP com esse bot e deixe o webhook do bot desconfigurado.

1. Crie um bot dedicado com `/newbot` no [@BotFather](https://t.me/BotFather).
   Guarde o token no servidor. Não envie credenciais em chats ou commits.
2. Em `web/.env.docker`, defina `ERP_TELEGRAM_BOT_TOKEN` com o token do bot,
   `ERP_TELEGRAM_SERVICE_KEY` com a credencial `service_role` do mesmo Supabase
   e `ERP_TELEGRAM_ATIVO=1`. Mantenha as duas credenciais privadas. Para
   desenvolvimento local, use `web/.env.local` e um bot de teste separado.
3. Com o Supabase local atualizado, execute na raiz do projeto
   `docker compose -f compose.supabase.yml up -d --build --wait web`.
   O indicador **Bot configurado** reflete a configuração do servidor.
   Confirme a conexão com um teste em seu próprio chat e um cliente de teste.
4. O cliente deve abrir o bot em conversa privada, enviar `/start` e
   repassar o código ao consultor por um canal já conhecido. O código vale
   30 minutos e é consumido na vinculação. Confira a identidade antes de
   prosseguir. O número de telefone usado no envio manual é independente.
5. Como administrador, abra o perfil financeiro do cliente ativo com
   recorrência Pix já salva. Em **Telegram automático**, cole o código,
   escolha dois ou três avisos e clique em **Ativar lembretes**.
   Cada conversa pode ser associada a um cliente de cada vez.
6. Para cancelar, o cliente envia `/stop` ou `/parar` no bot. A administração
   também pode usar **Desvincular Telegram** no perfil financeiro. Para
   suspender o bot inteiro, defina `ERP_TELEGRAM_ATIVO=0` e recrie o serviço.
   Esse último procedimento preserva os vínculos.

Com dois avisos, o ERP verifica o dia do vencimento e três dias depois.
Com três, inclui também três dias antes. A verificação ocorre das 9h até
antes das 18h no fuso `America/Recife` e alcança somente mensalidades já
geradas. Quando o vencimento cai nos três primeiros dias do mês, gere a
competência seguinte com antecedência se desejar o aviso prévio. Se o ERP
ficar indisponível por toda a janela, o aviso daquele dia é ignorado.

O banco reserva cada etapa uma única vez e evita duas reservas para a mesma
mensalidade no mesmo dia. A carteira mostra o último resultado do bot para
lançamentos abertos. **Aceito pelo Telegram** indica que a API aceitou a
mensagem. A leitura e o pagamento precisam de confirmação separada. Se o
envio ficar sem confirmação, incerto ou recusado, confira a conversa e use
o envio manual se necessário. O ERP não repete a mesma etapa automaticamente.

## Integração bancária futura

Para automatizar a baixa, emita um Pix dinâmico por lançamento com valor, vencimento e identificador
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
