# Plano de melhorias do ERP

Registro das propostas de 22 de dezembro de 2026 para a reescrita Next.js e
Supabase. As prioridades são propostas. Homologue cada módulo e aplique
o [Padrão Adriano v1.0](GOVERNANCA.md) antes de propor uma versão.

Os lembretes atuais permitem revisar e abrir rascunhos no WhatsApp e no Telegram.
O bot do Telegram foi validado em simulação. Para confirmar o fluxo com o provedor,
teste em conversa própria com um cadastro fictício. O [guia de lembretes](INTEGRACAO_PIX_WHATSAPP.md)
detalha o vínculo por cliente, o agendamento de dois ou três avisos por mensalidade
e o cancelamento. A baixa bancária real continua dependendo de registro no ERP.

| Prioridade | Melhoria | Resultado a conferir |
| --- | --- | --- |
| Alta | Pix com Mercado Pago | Em homologação, gerar QR Code e Pix Copia e Cola por lançamento. Validar valor, referência e confirmação autenticada. Conciliar de forma idempotente e interromper os lembretes após a baixa. |
| Alta | Painel financeiro | Exibir recebido, a receber e em atraso por competência e cliente, com totais reconciliados com os lançamentos. |
| Alta | Histórico de lembretes | Mostrar por cliente as tentativas, o canal, a data e o resultado conhecido. Registrar o envio manual como informado pela equipe e o aceite do bot como resposta da API. Definir acesso e retenção antes de guardar novos dados. |
| Média | Despesas e resultado mensal | Registrar despesas e apresentar receitas, despesas e saldo por período, com critérios de cálculo visíveis. |
| Média | Renovação de contratos | Destacar contratos próximos do vencimento e avisar a equipe uma vez por etapa configurada. |
| Média | Relatório mensal de horas | Mostrar horas trabalhadas, franquia e saldo por cliente e competência, com o mesmo total dos apontamentos. |
| Média | Backup diário com restauração testada | Automatizar as cópias de banco e arquivos, configurar retenção e validar a restauração em ambiente isolado. |
| Futura | Aplicativo instalável (PWA) | Permitir instalação no celular, com sessão, saídas e armazenamento compatíveis com a proteção dos dados. |
| Futura | Monitoramento e chamados | Vincular alertas a equipamentos e chamados da mesma empresa. Revisar autorização e dados coletados por integração. |

A primeira proposta de implementação é o Pix em ambiente de teste. Antes de
ativá-lo com dados reais, confirme as condições do provedor, o cadastro recebedor,
os dados compartilhados e o tratamento dos retornos. A adoção da Cloud API do
WhatsApp fica como decisão posterior, conforme a necessidade de automatizar
esse canal e as condições da Meta.


## Implementação de 26 de dezembro de 2026

- Financeiro recebeu painel de carteira e caixa com filtro mensal, despesas,
  renovação de contratos, relatório de horas e histórico de lembretes.
- Pix Orders está disponível para cadastros fictícios no Supabase local
  quando as credenciais de teste estão configuradas. A validação com uma conta
  real de teste do provedor depende dessas credenciais.
- A instalação como aplicativo usa manifesto e ícones e requer origem
  segura. Monitoramento tem entrada opcional para Alertmanager com
  lista de equipamentos explícita.
- O script de backup e as unidades de agendamento estão disponíveis. A
  ativação do timer depende do destino, espaço e política de retenção do
  ambiente. [Roteiro de operação](OPERACAO_MELHORIAS_ERP.md)
