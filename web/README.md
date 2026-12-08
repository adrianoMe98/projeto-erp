# ERP com Next.js e Supabase

Esta é a base da reescrita. O Django continua na raiz; não há substituição automática
da instalação do homelab, importação dos dados antigos ou publicação do ambiente.

Implementado: login por e-mail/senha com Supabase Auth, renovação de sessão em cookies,
acesso pendente, saída da conta e lista, busca, paginação, criação e edição de clientes.
O cliente final tem somente consulta ao próprio cadastro. Operadores e administradores
podem cadastrar e editar a carteira. Desative cadastros para preservá-los: a aplicação
não permite exclusão.

Em **Chamados**, o cliente abre e acompanha solicitações da própria empresa e consulta
a franquia, o consumo e o saldo do mês em `America/Recife`. A equipe também cria e
edita chamados, vincula equipamentos da empresa, registra horas manuais e consulta os
apontamentos. O cronômetro inicia em **Em andamento**, acumula ao sair desse estado e
converte o total em um apontamento ao concluir. Cancelar descarta o tempo em aberto.

Em **IPAM**, a equipe cadastra equipamentos, VLANs, seções e VRFs por cliente.
Crie um bloco raiz e abra seu detalhe para cadastrar filhos, conferir a prévia de
subdivisão e alocar blocos IPv4 ou IPv6. O detalhe exibe ocupação, mapa, histórico
e o próximo IP livre. O endereço sugerido pode ser usado no formulário de cadastro.
Clientes consultam as redes e os endereços da própria empresa em modo de leitura.

Em **Financeiro**, a equipe cadastra mensalidade, dia de vencimento e forma de
pagamento por cliente. Os lançamentos registram valor, referência, vencimento, estado
e data de pagamento. Use **Modelos de contrato** para criar a minuta com as variáveis
exibidas no formulário. A vigência padrão é de um ano, com ajuste de 29 de fevereiro
para 28 de fevereiro no ano seguinte.

A equipe imprime a minuta em A4 e anexa o PDF assinado pelo cadastro do contrato.
O portal do cliente mostra seu perfil financeiro, pagamentos e contratos ativos.
A minuta fica disponível para contratos ainda sem PDF assinado. Os modelos podem
usar os dados contratuais do representante para preencher os campos pertinentes.

Em **CGNAT**, a equipe cadastra planos IPv4 com rede compartilhada RFC 6598,
rede pública, faixas de portas, interface e limite de assinantes. O PostgreSQL
valida a capacidade e fixa a distribuição na geração. Os quatro destinos
são RouterOS 6, RouterOS 7, iptables e nftables. O histórico mantém o mapa
de IPs e portas e os dados da geração. A equipe pode liberar ou revogar o
PDF de cada arquivo no portal do próprio cliente.

## Pix simulado

Em **Financeiro**, abra os lançamentos de um cliente. A equipe pode gerar a
cobrança a partir de um lançamento aberto e confirmar o pagamento da simulação.
O cliente consulta as próprias cobranças, com QR Code e código marcados como
não pagáveis. Uma simulação pendente vale por 24 horas e pode ser renovada
depois de expirar ou quando o valor do lançamento mudar.

O recurso começa desativado. Para habilitá-lo no stack **local de desenvolvimento**
depois de aplicar as migrations, execute como administrador do PostgreSQL:

```sql
update private.pix_simulado_config set habilitado = true;
```

Para testar a confirmação via webhook, defina `ERP_PIX_WEBHOOK_TOKEN` e
`ERP_PIX_WEBHOOK_SERVICE_KEY` no ambiente do servidor. Use um token de teste e a
chave `service_role` do Supabase local. Envie `POST /api/pix/webhooks/simulador`
com o cabeçalho `X-Simulator-Token` e um JSON com `event_id`, `event_type`
igual a `pix.paid`, `txid`, `amount` em formato decimal e, opcionalmente,
`paid_at` como um instante ISO 8601 com fuso. A primeira confirmação retorna
`new: true` e o reenvio válido do evento retorna `new: false`.

A configuração do banco controla também a consulta e as operações pela API.
A suíte `npm run test:integration` executa o cenário de Pix quando o simulador
estiver habilitado no stack local. Os testes SQL exercitam os dois estados em
uma transação revertida.

## Instalar e executar

Node.js 22 ou superior (validado com Node 24). Na pasta `web`:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Configure em `.env.local` a URL do projeto de **desenvolvimento** e sua chave pública
publishable (ou anon legada):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=SUA-CHAVE-PUBLICA
```

Use somente a chave pública nas variáveis `NEXT_PUBLIC_*`. Sem configuração, o aplicativo
exibe o estado de preparação.

Para anexar PDFs, configure `ERP_CONTRATOS_UPLOAD_KEY` em `.env.local` no servidor,
com a chave `service_role` do mesmo projeto Supabase. O servidor usa essa credencial
após autenticar a equipe e validar o limite de 10 MB e a assinatura do PDF.
Os downloads usam a sessão de quem acessa e respeitam as políticas do bucket privado.

Na VM que usa a porta 3001, inicie o frontend com `npm run dev -- --port 3001`.
Para acessar o servidor de desenvolvimento pela rede, defina `ERP_DEV_ORIGINS`
em `.env.local` com os IPs ou nomes de host usados no navegador, separados por vírgula.
Use somente o host em cada entrada, por exemplo `ERP_DEV_ORIGINS=192.168.1.20`.

## Banco e contas

O schema está em `../supabase/migrations/20261111000000_base_erp.sql`. Aplique-o somente
num projeto Supabase novo de desenvolvimento. Para um projeto hospedado, use o SQL
Editor autenticado ou o fluxo oficial de migrations do Supabase após vincular o destino
correto. Nenhuma migration foi aplicada remotamente por este código.

No Supabase Auth, desative a inscrição pública e crie o usuário da equipe com e-mail
confirmado. As telas do ERP não criam usuários nem definem privilégios. Depois de criar
a conta, um administrador confiável vincula seu UUID no SQL Editor:

```sql
insert into public.perfis (id, nome, papel, cliente_id)
select id, 'Administrador', 'admin', null
from auth.users
where email = 'SEU-EMAIL-ADMINISTRATIVO';
```

Para uma conta de cliente, crie a conta no Auth e um perfil com `papel = 'cliente'` e
`cliente_id` apontando para o cadastro correto. Só faça isso após conferir o vínculo.
Contas sem perfil não têm acesso aos cadastros. Os papéis não vêm de `user_metadata`,
e o usuário comum não pode editar seu próprio papel. As políticas RLS são a proteção
definitiva, inclusive para chamadas diretas à API.

## Supabase local

Na raiz do repositório, com Docker disponível:

```sh
web/node_modules/.bin/supabase start
web/node_modules/.bin/supabase test db
```

O projeto local chama-se `erp-rewrite`, com API na porta 54321 e PostgreSQL na 54322.
Auth, banco, API e Storage são necessários. As credenciais geradas pelo CLI são exclusivamente locais. Consulte
`supabase status` sem copiar as chaves privilegiadas para o frontend ou para o Git.
Não execute `db reset`, `db push` ou comandos com `--linked` contra um banco existente
para tentar resolver falhas. Os testes SQL usam transações revertidas.

Para atualizar a base local existente, confirme o destino e aplique as
migrations pendentes na raiz do repositório:

```sh
web/node_modules/.bin/supabase migration list --local
web/node_modules/.bin/supabase migration up --local
```

A migration de Helpdesk acrescenta a franquia de 10 h aos cadastros existentes e
cria chamados, apontamentos e o cadastro de equipamentos usado para os vínculos.
A equipe pode editar a franquia na ficha do cliente. As notas dos apontamentos são
acessíveis à equipe, e o saldo exibido inclui todos os lançamentos do mês de cada empresa.

O IPAM reutiliza o cadastro de equipamentos do Helpdesk e acrescenta VLANs, seções,
VRFs, blocos `cidr`, endereços `inet` e histórico. A VRF vazia representa a tabela
padrão. Blocos filhos compartilham cliente, seção e VRF com o pai. Endereços desativados
continuam ocupando espaço até serem reutilizados pelo próprio cadastro. O mapa exibe
blocos de até 1.024 endereços e a subdivisão gera até 256 blocos por operação. O lote
de VLANs aceita até 512 números, preservando as VLANs que já existem.

Se a instalação local ainda estava com o Storage desativado, reinicie o stack uma
vez com o `config.toml` atualizado para inicializar as tabelas de Storage. O comando
de parada abaixo preserva os volumes locais. A migration de contratos cria o bucket
privado `contratos-assinados` e as permissões de leitura do arquivo vigente.

```sh
web/node_modules/.bin/supabase stop --project-id erp-rewrite
web/node_modules/.bin/supabase start
```

## Validação

```sh
cd web
npm run check
npm run format:check
CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e
```

O teste de navegador cobre os temas claro/escuro com as variáveis públicas vazias
no servidor de teste. Use o Chromium instalado pelo Playwright ou informe `CHROMIUM_PATH`.
O Playwright usa a porta 3100 por padrão. Defina `PLAYWRIGHT_PORT` para escolher outra.
Para rodar o build de validação com o servidor de desenvolvimento ativo, use
`ERP_NEXT_VALIDATION=1 npm run check`.
As políticas RLS são validadas por `supabase test db`, com usuários distintos.

Para validar login, clientes, Helpdesk, IPAM, contratos, financeiro e isolamento com Supabase real local,
execute após subir o stack e aplicar as migrations. A suíte também testa duas conclusões
concorrentes de um chamado e duas alocações simultâneas no mesmo bloco:

```sh
CHROMIUM_PATH=/usr/bin/chromium npm run test:integration
```

Esse runner aceita apenas a API local. A chave administrativa local é passada somente
ao processo dos testes para criar e remover suas próprias fixtures; não é gravada
no aplicativo nem usada contra projetos hospedados.

Em máquinas com proxy Docker, o BusyBox wget do container Auth pode ignorar `no_proxy`
e encaminhar o próprio healthcheck de loopback para o proxy. Nesta validação em nuvem,
foi necessário ajustar o wget dos containers de teste para usar conexão local somente
em URLs `127.0.0.1`/`localhost`, preservando o proxy para destinos externos.

O código legado mantém seu próprio setup/check em `scripts/codex-*.sh`.

Validação local em 11/11/2026: build e TypeScript aprovados, 12 testes unitários,
15 testes RLS em PostgreSQL/Supabase local e 5 cenários de navegador (dois sem
configuração e três com Auth/API reais). O Django preservado também aprovou seus
57 testes e 12 testes de manutenção. Não houve validação de um projeto hospedado.

## Próximas etapas

1. Vincular o projeto Supabase escolhido e homologar acessos com a equipe.
2. Migrar CGNAT e Pix simulado com testes de paridade.
3. Homologar backup e restauração e preparar o plano explícito de importação.

Recuperação de senha por e-mail, gestão de usuários pela interface, CGNAT,
Pix e importação do legado seguem no plano. A passagem para produção exige
homologação e um plano de migração dos dados, não apenas a publicação do frontend.

### Padrão visual

Use a estrutura `Workspace` nas áreas autenticadas. Ela inclui navegação, busca
de rede, identificação da sessão e alternância de tema. O tema inicial é escuro
e a preferência fica no navegador. Os tokens de `src/app/globals.css` também
estão disponíveis como classes Tailwind, como `bg-canvas`, `bg-surface`,
`text-ink`, `text-muted` e `border-line`. Use `font-mono` para IPs, CIDRs,
máscaras e outros valores técnicos.

No painel IPAM, a capacidade vem dos blocos superiores de cada domínio para
evitar contagem repetida. O mapa lista até 1.024 endereços por bloco. O fatiamento
em /24 recebe um IPv4 de /16 a /23 e grava o pai e os filhos em uma única
transação. A lixeira desativa o bloco e mantém suas alocações e seu histórico.
