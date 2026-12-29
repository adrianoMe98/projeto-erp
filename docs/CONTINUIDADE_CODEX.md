# Continuidade do ERP no Codex

Registro de importação: 30/10/2026. Responsável pelo projeto: Adriano.

Desde 22/12/2026, o [Padrão Adriano v1.0](GOVERNANCA.md) orienta as mudanças
no legado e na reescrita. Consulte o [plano de melhorias do ERP](PLANO_MELHORIAS.md)
para retomar a evolução do Supabase e o [inventário inicial de dados](PRIVACIDADE_ERP.md)
para mudanças com impacto em privacidade.

## Reescrita iniciada em 11/11/2026

Adriano solicitou reescrever o ERP usando Supabase. A primeira etapa está na branch
`feat/supabase-base`, derivada de `development`, com uma aplicação Next.js/TypeScript
em `web/` e migrations/políticas RLS em `supabase/`. Consulte `web/README.md` para
setup, escopo e testes. O ponto inicial é autenticação, perfis e clientes; IPAM,
helpdesk, contratos, financeiro e arquivos ainda dependem de novas etapas.

O Django e suas migrations foram preservados. Não houve importação automática de dados,
troca da aplicação no homelab, configuração de projeto hospedado ou publicação do ambiente.
As instruções históricas abaixo continuam descrevendo o legado 1.3.

### Inventário para retomar a reescrita em 07/12/2026

A base Supabase é `da7260d` (`feat/supabase-base`). A referência funcional do Django é
`f8d5326` (`development`), que já serializa a alocação IPAM no PostgreSQL. `34b48aa`
representa a `main` original. O pacote estável 1.2.0 tem histórico próprio no homelab.
`d88ad24` (`feat/ipam-homologacao-1.3.0`) foi consultado separadamente por `git show`.

| Módulo | Comportamento conferido em código e testes Django | Etapa Supabase |
| --- | --- | --- |
| Acesso e clientes | `portal/backends.py` exige um candidato único por usuário ou e-mail. `portal/views.py` encaminha equipe, cliente e conta sem vínculo. As rotas de senha usam as views Django. `gestao/models.py` contém endereço, dados do representante e franquia. | Preservar login por e-mail, perfis, sessão, isolamento e edição atuais. Auditar e-mails ausentes ou ambíguos e nomes usados antes de oferecer compatibilidade de identificadores. Projetar recuperação de senha e restringir os campos pessoais na etapa de cadastro. |
| Helpdesk e horas | `portal/forms.py` limita o título a 5–200 caracteres e exige descrição com ao menos 10. O portal abre chamados próprios, sempre em `A`. `helpdesk/models.py` usa `A`, `E`, `G`, `C`, `X`. Entrar em `E` retoma o cronômetro, sair de `E` acumula segundos, concluir lança horas arredondadas a dois decimais e cancelar em `X` descarta o tempo em aberto. O Admin registra apontamentos manuais. `gestao/models.py` subtrai da franquia (10 h por padrão) os apontamentos datados no mês em `America/Recife`, fuso definido em `core/settings.py`. | Primeiro módulo. A equipe gerencia chamados, registra horas e vincula equipamentos do próprio cliente. O cliente vê seus chamados e o saldo agregado do mês. |
| Infraestrutura e IPAM | `infraestrutura/models.py`, `forms.py`, `views.py`, `ipam.py` e testes cobrem inventário, VLAN em lote (até 512), seções, VRFs, hierarquia, registros de IP, busca, mapa de até 1.024 endereços, subdivisão de até 256 blocos e histórico transacional. O portal consulta apenas o domínio do cliente. | Migrar com `cidr`/`inet`, restrições de domínio, cálculo por intervalos e concorrência testada. Em `d88ad24`, a família é preservada para `::1/128` e `::/0` → `::/16`, além de regressões de IPv6, VRF e isolamento. |
| Contratos e financeiro | `gestao/models.py`, Admin, template de impressão e portal registram valor decimal, vencimento, forma de pagamento e situação dos lançamentos. A vigência padrão é um ano com ajuste de 29/02 para 28/02. O contrato aceita PDF de até 10 MB com assinatura `%PDF-`. A impressão renderiza contexto Django com sanitização HTML. | Restringir variáveis aos campos permitidos e vincular arquivos privados ao cliente. Verificar os limites e a vigência com testes de paridade. |
| CGNAT | `cgnat/services` calcula mapeamentos determinísticos para até 4.096 assinantes. Gera RouterOS 6/7, iptables e nftables. A equipe baixa scripts; o cliente baixa apenas PDF do próprio plano quando habilitado. | Usar os casos do Django como resultados esperados e compartilhar o cálculo entre script e PDF. Homologar artefatos para aplicação manual no laboratório. |
| Pix simulado | `pagamentos/services/simulator.py` bloqueia a cobrança na confirmação, valida tipo de evento e valor, reaproveita `event_id` e baixa o lançamento vinculado. A rota exige token e a exibição é identificada como simulação. | Preservar isolamento, consistência e idempotência. Manter desativado por padrão em produção. |
| Operação e dados | `core/views.py`, Compose, `erpctl` e `docs/AMBIENTES_E_ATUALIZACOES.md` registram healthcheck, ambientes separados, backup, atualização por checksum e rollback de código. | Homologar backup e restauração em desenvolvimento. Planejar importação em simulação com contagens, conciliação, mapa de IDs e tratamento próprio de contas e anexos. |

O roteiro em `d88ad24:docs/HOMOLOGACAO_IPAM_1.3.md` registra validação SQLite e pendências
de PostgreSQL concorrente, Docker real, saúde do homelab e conferência visual. Os testes
do stack novo devem produzir suas próprias evidências. Importação CSV/XLSX, descoberta,
pools DHCP, permissões finas e PSP Pix real eram propostas de evolução. Importação de dados
reais e corte para produção terão validação e destino próprios.

### IPAM no Supabase

A navegação organiza o IPAM por cliente, seção, VRF, bloco e endereço. O catálogo
inclui equipamentos, VLANs e geração em lote. A referência de fluxo para a organização,
a busca e os indicadores de espaço foi a lista de funcionalidades do phpIPAM.
[Funcionalidades do phpIPAM](https://phpipam.net/documents/features/)

As migrations `20261207210000` e `20261207210100` reutilizam as tabelas de clientes,
perfis e equipamentos da base. O PostgreSQL valida hierarquia e vínculos, calcula as
faixas IPv4/IPv6 com precisão inteira e registra a subdivisão na mesma transação que
cria os blocos. O indicador de ocupação inclui IPs desativados para corresponder à
sugestão de espaço livre. A contagem de IPs em uso direto continua excluindo desativados.

O Helpdesk mantém o instante de início e os apontamentos no banco. A correção de
exibição inicializa o cronômetro no servidor, avança por tempo monotônico no navegador
e usa `ERP_DEV_ORIGINS` para os endereços de desenvolvimento pela rede da VM.

### Contratos e financeiro no Supabase

A migration `20261207230000` reaproveita clientes e perfis para registrar mensalidades,
lançamentos e contratos. Valores financeiros ficam em `numeric(10,2)`. A baixa exige
data de pagamento, e a vigência padrão de um ano trata o aniversário bissexto.

A biblioteca de modelos, as notas financeiras e o cadastro do representante são
acessíveis à equipe. A minuta recebe os campos permitidos que o texto efetivamente
referencia e pode ser impressa em A4. O cliente consulta pagamentos e contratos próprios
e ativos, com a minuta dos contratos ainda sem PDF assinado.

O servidor valida cada PDF antes do envio. O bucket aplica também o limite de 10 MB
e o tipo de arquivo. A política de leitura acompanha o vínculo atual do documento
com o contrato. [Controle de acesso do Supabase Storage](https://supabase.com/docs/guides/storage/security/access-control)

### CGNAT no Supabase

A migration `20261208010000` usa os perfis do ERP para proteger o cadastro de
planos e os relatórios. O banco calcula faixas consecutivas no IPv4 público
para até 4.096 assinantes e guarda todos os destinos de uma solicitação com
o mesmo retrato do plano. A interface reaproveita a navegação e os temas do ERP.

A equipe gera e baixa RouterOS 6/7, iptables e nftables. O PDF A4 usa o mesmo
mapa, com o SHA-256 do script correspondente. O compartilhamento começa
desativado e pode ser alterado por geração, com isolamento entre clientes.
O laboratório Linux confirmou carga, reaplicação e tráfego TCP/UDP de ida e
volta em namespaces isolados. A validação em RouterOS fica para a homologação
em um roteador dedicado.

### Pix simulado no Supabase

A migration `20261208020000` acrescenta cobranças vinculadas ao lançamento e
eventos internos. A baixa valida valor e cliente, registra a primeira data em
`America/Recife` e protege o reenvio e a concorrência no PostgreSQL. A confirmação
pela equipe e o webhook usam a mesma função transacional. O QR Code conserva
o formato de simulação do Django e o recurso começa desativado no banco.

### Homologação integrada

A migration `20261208030000` acrescenta gestão de convites e perfis ativos
pelo administrador e bloqueia contas desativadas nas políticas RLS. O
Auth envia links de uso único para definir ou recuperar a senha e a VM
usa Mailpit para capturar os e-mails de teste. O endpoint `/health`
consulta Auth e banco. O [roteiro de homologação](HOMOLOGACAO_SUPABASE.md)
reúne os testes por módulo, o backup e o ensaio de recuperação, além do
planejamento offline da importação de dados Django.

## Base importada

O desenvolvimento parte do pacote `projeto-erp-v1.3.0-dev.3.tar.gz`, SHA-256
`df7fb1fa737aa3c681e93c95b29b78abb757ba67c0ac170d9d2a0652a65e2d6b`.
O pacote foi preparado fora do GitHub. Sua importação acumula todas as mudanças desde o
commit original `34b48aa164eaf6fe814c164bc0c3c250c6db441f`, não apenas o IPAM.

A versão é preservada. Esta importação acrescenta o `AGENTS.md`, este documento e os
scripts de preparação e validação para o Codex. A primeira execução no PostgreSQL do
GitHub Actions também identificou um ajuste no bloqueio transacional do IPAM, descrito abaixo.

## Ambientes e branches

- `development`: código importado da `1.3.0-dev.3` para continuar a homologação.
- `main`: código original do repositório, anterior aos pacotes desta conversa.
- Produção no homelab: pacote estável `1.2.0`, em diretório separado, porta 8020.
- Desenvolvimento no homelab: diretório separado, porta 8021.

A produção 1.2.0 ainda não foi sincronizada como uma versão estável no GitHub. Importar o
desenvolvimento não altera os containers nem transforma a `main` em cópia da produção.

## Funcionalidades já implementadas

- Django mantido, com dependências travadas, PostgreSQL no Docker, Gunicorn, WhiteNoise,
  healthcheck, configurações externas e proteções de integridade.
- Login único por usuário ou e-mail, roteamento por perfil, recuperação de senha e temas
  claro/escuro no login, portal e Admin.
- CGNAT determinístico para RouterOS 6, RouterOS 7, iptables e nftables, com scripts e
  relatório PDF visível ao cliente. As regras não são aplicadas automaticamente.
- Pix exclusivamente simulado: QR, webhook autenticado/idempotente e baixa financeira.
  Produção mantém `PIX_ENABLED=0`; não há PSP de pagamentos reais integrado.
- `erpctl` para instalação, atualização com checksum, backup e rollback de código.
  O rollback do código não desfaz migrations nem restaura automaticamente o banco.
- IPAM dedicado em `/ipam/`, com hierarquia IPv4/IPv6, seções, VRFs, pesquisa, ocupação,
  subdivisão limitada, sugestão de espaço livre, mapa limitado e histórico de operações.
- Portal com consulta das redes do próprio cliente, somente leitura.

O phpIPAM é referência de fluxo para a evolução do módulo. Não há paridade completa de
recursos: importação/exportação em massa, descoberta automática e permissões mais granulares
ainda precisam de escopo e implementação.

## Pendência que bloqueava a homologação

O erro inicial de permissão estava associado ao bind mount do diretório dev. A dev.3 ajusta
o acesso à raiz no deploy e instala o entrypoint fora do mount em `/usr/local/bin`.

O último log analisado avançava até `migrate`, mas o PostgreSQL recusava a senha do usuário
`erp_dev_admin`. Não houve confirmação posterior de recuperação no homelab.

Antes de novas alterações na instalação, seguir `docs/RECUPERACAO_DEV.md`: executar
`./erpctl doctor development`, verificar a configuração e, se necessário, usar
`./erpctl db-password development`. Esse comando exige terminal interativo e backup antes
de alterar a senha. Nunca apagar volumes ou copiar credenciais da produção para o dev.

## Preparar o ambiente do Codex

Selecione este repositório e a branch `development`. Use Python 3.12 e configure como
comando de preparação:

```sh
sh scripts/codex-setup.sh
```

Para validar uma tarefa:

```sh
sh scripts/codex-check.sh
```

O setup instala as dependências; não inicia Docker, não executa migrations na instalação do
homelab e não cria administradores. O check usa SQLite local para os testes e não carrega
arquivos de credenciais. A pipeline do GitHub inclui um serviço PostgreSQL 16.

## Evidências e limites

Na preparação da dev.3 foram aprovados 57 testes Django em SQLite e 12 testes de manutenção
com Docker simulado. O registro histórico está em `docs/VALIDACAO.md`.

Na importação foi executado o setup em um ambiente virtual novo com Python 3.12 e as
dependências travadas. O `codex-check.sh` aprovou 57 testes Django, 12 testes de manutenção,
lint, formatação, checks Django, ausência de migrations pendentes e sintaxe dos scripts.
O ambiente publicado na interface do Codex e o resultado do GitHub Actions devem ser
conferidos separadamente. A construção da imagem, a recuperação real da senha e o
comportamento das regras CGNAT nos equipamentos dependem do homelab.

### Ajustes identificados na primeira pipeline

O PostgreSQL não permite aplicar `FOR UPDATE` às relações opcionais trazidas por outer join.
A alocação IPAM passa a bloquear somente a própria sub-rede pai com
`select_for_update(of=("self",))`, mantendo a transação e o carregamento das relações.
O teste existente de alocação atômica cobre esse caso quando executado em PostgreSQL.

Na pipeline, `collectstatic` ocorre antes dos testes para disponibilizar o manifesto usado
com `DEBUG=0`. Apenas a etapa dos testes funcionais HTTP desativa o redirecionamento para
HTTPS. O check de segurança de produção continua com HTTPS obrigatório, cookies seguros e
HSTS habilitados. Não há novas migrations nesses ajustes.

## Próxima tarefa registrada na importação da linha Django

Confirmar o healthcheck da dev.3 em `http://IP-DO-HOMELAB:8021/health/` e homologar o IPAM:
hierarquia e subdivisão IPv4/IPv6, VRFs, blocos livres, permissões e isolamento entre clientes.
Registrar os ajustes encontrados em uma branch derivada de `development`, com testes
direcionados, sem promover a linha 1.3 para produção automaticamente.
