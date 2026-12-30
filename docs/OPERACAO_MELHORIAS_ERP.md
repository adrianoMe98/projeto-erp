# Validação das melhorias do ERP

## Financeiro

Em **Financeiro → Painel financeiro**, selecione mês e empresa. A carteira
usa a competência da mensalidade, ou o mês de vencimento nos lançamentos
avulsos. O caixa usa a data da baixa para entradas e a data de pagamento
para despesas. O saldo corresponde à diferença entre eles. Despesas
gerais só entram no total de todas as empresas. Despesas canceladas
continuam no histórico.

O relatório de horas soma os apontamentos do mês e compara o total com
a franquia vigente no cadastro. Os avisos de renovação ficam no painel
da equipe e podem ser marcados como vistos. As etapas são 30 dias, 7 dias
e vencimento. Alterar a data do contrato inicia uma nova sequência.

Em **Cobranças mensais → Revisar lembrete**, abra o canal autorizado,
envie pelo aplicativo e use **Registrar envio manual**. O histórico
mostra declarações da equipe e respostas registradas pelo bot, sem
guardar o texto ou número de telefone novamente. São exibidos os
últimos 180 dias. A rotina SQL remove os registros manuais que vencem
esse prazo. Os registros automáticos existentes continuam a proteger a
idempotência. Consulte o [inventário de dados](PRIVACIDADE_ERP.md).

## Pix do Mercado Pago em teste

A integração começa desligada. Use apenas o Supabase local e cadastros
fictícios com e-mail `@example.test`. Separe as credenciais de teste no
[arquivo de exemplo](../web/.env.docker.example). Preencha
`ERP_MP_AMBIENTE=teste`, `ERP_MP_TOKEN_TESTE`,
`ERP_MP_RECEBEDOR_TESTE`, `ERP_MP_SEGREDO_WEBHOOK` e
`ERP_MP_SERVICE_KEY` no arquivo privado da homologação. Confira o ambiente
das credenciais no painel do Mercado Pago. O prefixo do token pode ser
igual nos dois ambientes. [Compra de teste com Pix](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/integration-test/pix)

Em **Cobranças mensais**, abra **Pix de teste** em um lançamento Pix fictício
e gere a ordem. Confira o QR, o código e a situação. O e-mail e o nome
enviados ao provedor são os valores fictícios previstos pela documentação.
O ERP valida recebedor, referência, conta, método e valores. O teste de
aprovação do Mercado Pago é automático. Em caso de falha na primeira
criação, o mesmo identificador é reutilizado por até 15 minutos. Uma ordem
já vinculada pode ser conciliada pela ação **Consultar situação**. Esta
etapa admite uma ordem por lançamento de teste.

Para testar a notificação usando o provedor, configure em **Order** a URL
HTTPS de homologação que termina em `/api/pix/webhooks/mercado-pago`.
Restrinja a exposição ao endpoint autorizado. A assinatura autentica a
notificação e uma consulta posterior confirma a ordem. A baixa é
idempotente. Uma divergência ou um estorno posterior à baixa exige
revisão pela equipe. [Notificações de Orders](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/notifications)

## Aplicativo instalável

Abra o ERP em HTTPS e use a opção **Instalar aplicativo** ou
**Adicionar à Tela de Início** do navegador. Em laboratório, localhost
também é aceito por navegadores compatíveis. O aplicativo depende da
conexão com o ERP e usa a mesma sessão. O manifesto inclui os ícones
e a abertura em janela própria. Nenhuma tela autenticada é armazenada
por um service worker. [Requisitos de instalação de PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)

## Receber alertas de equipamentos

O endpoint passivo `/api/monitoramento/alertmanager` recebe alertas do
Alertmanager pelo webhook v4. Use HTTPS em uma rede autorizada. Configure
`ERP_MONITORAMENTO_TOKEN` com um segredo dedicado de pelo menos 32
caracteres, `ERP_MONITORAMENTO_SERVICE_KEY` com a credencial de serviço
do ambiente e `ERP_MONITORAMENTO_EQUIPAMENTOS` com os UUIDs autorizados,
separados por vírgulas. No emissor, use autorização Bearer a partir de um
arquivo privado e defina a etiqueta `erp_equipamento_id` com o UUID do
equipamento no ERP. [Configuração do webhook Alertmanager](https://prometheus.io/docs/alerting/latest/configuration/#webhook_config)

O ERP usa o equipamento para determinar a empresa do chamado. Alertas
repetidos com o mesmo equipamento, início e fingerprint preservam um
único chamado. O endpoint trata alertas abertos e ignora anotações e URLs
do emissor. O encerramento fica com a equipe. [Inventário de dados](PRIVACIDADE_ERP.md)

## Backup diário

O script [backup-supabase.sh](../scripts/backup-supabase.sh) confere o
projeto explícito, restringe permissões, valida os arquivos e só publica
o diretório quando a cópia termina. O backup online é descartado se os
metadados do Storage mudarem durante a cópia. Para uma cópia consistente
destinada a migração, pause as escritas conforme o
[roteiro de recuperação](HOMOLOGACAO_SUPABASE.md#backup-e-recuperação).

Para agendar às 3h45 de Fortaleza, use o serviço e o timer de
[systemd](../docker/systemd/erp-supabase-backup.timer). Instale os dois
arquivos como unidades de usuário, ajuste o `WorkingDirectory` à pasta
do ERP e configure em `~/.config/erp-supabase/backup.env` o
`ERP_BACKUP_PROJETO` e um caminho absoluto privado em
`ERP_BACKUP_DESTINO`. O usuário da unidade precisa de acesso ao Docker.
Confira que o destino tem espaço e defina a política de retenção.
O script preserva backups anteriores. Valide uma execução e uma
restauração isolada antes de habilitar o timer no ambiente desejado.
