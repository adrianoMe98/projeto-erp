# Instruções para trabalhar no ERP

Estas instruções valem para todo o repositório. A comunicação com Adriano e os textos da
interface devem ser em português do Brasil.

## Governança de engenharia

- Leia o [Padrão Adriano v1.0](docs/GOVERNANCA.md) antes de alterar o projeto.
  Ele se aplica ao ERP legado e à reescrita. Preserve também as regras
  específicas dos diretórios em que trabalhar.
- Em mudanças que tratem dados pessoais ou integrem serviços externos,
  atualize o [inventário inicial de dados](docs/PRIVACIDADE_ERP.md) e registre
  as decisões de privacidade e segurança que precisem da revisão do responsável.
- Para entregar uma mudança, registre as evidências e os limites da validação
  no [modelo de PR](.github/pull_request_template.md). A autorização para
  publicar uma versão, fazer merge ou alterar produção é específica a cada ação.
- Consulte o [plano de melhorias](docs/PLANO_MELHORIAS.md) ao retomar a reescrita.
  As propostas ali registradas dependem da priorização de Adriano.

## Estado e fluxo de trabalho

- A linha atual é `1.3.0-dev.3`, importada para `development`. Leia
  `docs/CONTINUIDADE_CODEX.md` antes de retomar o trabalho.
- A produção do homelab usa o pacote estável `1.2.0` em outro diretório. A `main` ainda
  representa o código original anterior aos pacotes; não a trate como cópia dessa produção.
- Derive branches de tarefa de `development` e entregue mudanças por pull request.
  Promoção para estável, merge e deploy dependem do escopo autorizado por Adriano.
- Preserve o histórico de migrations e os dados existentes. Nunca apague volumes para
  resolver falhas de instalação, permissões ou autenticação.

## Preparação e validação

Use Python 3.12. Instale as dependências travadas com:

```sh
sh scripts/codex-setup.sh
```

Valide as mudanças com:

```sh
sh scripts/codex-check.sh
```

O segundo comando usa SQLite local e configurações de teste; não carrega `.env` ou `.env.dev`
nem usa o PostgreSQL do homelab. A pipeline `.github/workflows/quality.yml` também testa em
PostgreSQL 16. Não declare uma execução simulada como validação real do Docker ou do banco.
Para mudanças em modelos, gere migrations e teste a preservação de dados; não edite migrations
já distribuídas. Para UI, confira login, portal e Admin nos dois temas.

## Organização

- A reescrita iniciada em 11/11/2026 usa `web/` (Next.js/TypeScript) e `supabase/`
  (Auth, migrations e RLS). Consulte `web/README.md`. Use Node.js 22 ou superior,
  `cd web && npm ci && npm run check`; valide o banco com `npm run test:db` e
  os fluxos reais locais com `npm run test:integration`. Nunca use chaves privilegiadas
  no frontend nem aplique migrations a um projeto Supabase existente sem definir o destino.
- O Django permanece como legado durante a transição. Não remova seus dados nem suponha
  que os módulos antigos já foram reescritos. A configuração/publicação do ambiente não
  faz parte desta reescrita.

- `core`: settings, URLs, healthcheck, metadados e arquivos estáticos.
- `gestao`: clientes, contratos e financeiro.
- `helpdesk`: chamados e apontamentos de horas.
- `infraestrutura`: IPAM, IPv4/IPv6, equipamentos, VLANs, seções e VRFs.
- `cgnat`: cálculo, adaptadores de geração e relatório PDF.
- `pagamentos`: Pix simulado e processamento idempotente de webhooks.
- `portal`: login unificado, permissões e acesso do cliente aos próprios dados.
- `erpctl`, `compose*.yml` e `docker/`: instalação e execução no homelab.

## Regras do domínio

- Toda consulta e alteração de dados do cliente deve respeitar seu isolamento. O IPAM do
  cliente é somente leitura nesta versão; ações operacionais exigem permissões adequadas.
- Considere cliente e VRF ao validar prefixos. Preserve hierarquia, pertencimento de IPs,
  restrições de sobreposição e alocação transacional.
- Não enumere espaços IPv6 grandes. Preserve os limites de geração e do mapa visual e use
  cálculos de intervalos/prefixos.
- O CGNAT gera scripts para RouterOS 6/7, iptables e nftables; não os aplica nos equipamentos.
  Mudanças nos geradores precisam de testes de distribuição de IPs/portas e validação em lab.
- O Pix permanece simulado e desativado por padrão em produção. Não emita cobranças reais
  sem a integração autorizada com um PSP, autenticação de webhook e idempotência.

## Configurações e dados

- Nunca versione `.env`, `.env.dev`, credenciais, dumps, bancos, uploads ou backups.
  Os arquivos `.env*.example` contêm apenas exemplos.
- Desenvolvimento e produção usam diretórios, projetos Compose, portas e volumes distintos.
  Use `erpctl` para selecionar o ambiente e evitar interferência de variáveis do terminal.
- Antes de mexer no instalador, leia `docs/RECUPERACAO_DEV.md`. O caso de senha recusada no
  homelab ainda precisa de confirmação do usuário; não registre essa pendência como resolvida.
- Mantenha as dependências travadas e limite mudanças à tarefa solicitada.

## Fluxo colaborativo de desenvolvimento com IA — v1.0

Este é o fluxo de trabalho adotado pelo mantenedor. As regras específicas de segurança, privacidade, licenciamento, ambiente e aprovação deste projeto continuam válidas; esta seção não amplia permissões nem substitui essas regras.

### Papéis e responsabilidades

- **Codex (agente principal):** analisa requisitos e arquitetura, implementa código, backend, banco, APIs, infraestrutura, automação, CI/CD e documentação; executa testes e corrige os achados da revisão. Não presume autorização para publicar ou implantar.
- **Antigravity (revisor independente):** por padrão revisa o diff e o commit indicado em modo somente leitura. Avalia funcionalidade, segurança, privacidade, desempenho, acessibilidade, UI/UX, arquitetura e regressões; sugere correções e testes. Pode implementar uma tarefa independente (por exemplo, UI/UX) somente quando atribuída explicitamente, em um checkout isolado, respeitando as mesmas regras e limites.
- **Dorothy (coordenação):** organiza prioridades, requisitos e critérios de aceite, acompanha issues, PRs, CI e evidências disponíveis no GitHub e prepara handoffs. Só altera arquivos, branches ou outros recursos quando solicitado e autorizado; não presume acesso ao checkout local nem comunicação automática entre agentes.
- **Adriano (mantenedor):** decide escopo, arquitetura, prioridades e riscos; revisa e autoriza merge, publicação e deploy. A aprovação de uma tarefa de desenvolvimento não autoriza automaticamente ações em produção.

### Processo de entrega

1. Antes de iniciar, leia este arquivo, instruções aninhadas e documentação relevante. Confirme repositório, branch, commit, diretório de trabalho, ambiente (DEV/STAGING/PROD), escopo e critérios de aceite.
2. Codex implementa em branch de tarefa, mantendo alterações pequenas e revisáveis. Preserve trabalho preexistente; não descarte mudanças de outro agente ou do mantenedor.
3. Registre o commit e o diff de revisão. Antigravity revisa a versão exata; durante revisão não modifique arquivos, não faça push, merge ou deploy. Entregue achados priorizados por gravidade, arquivo/linha, impacto, evidência, correção sugerida e teste. Diferencie observação, hipótese e falha reproduzida.
4. Codex analisa os achados, corrige o que for pertinente, solicita decisão do mantenedor quando necessário e repete os testes. Não aplique sugestões automaticamente se contrariarem regras de segurança, escopo ou compatibilidade.
5. Git e PR são o registro versionado. CI aprovada e revisão de IA são evidências, não substituem revisão humana ou homologação. Apenas o mantenedor autoriza merge, release e deploy; registre pendências e rollback conforme o projeto.

### Isolamento, handoff e segurança

- Um único agente escreve em cada checkout por vez. Para desenvolvimento paralelo, quando autorizado e compatível com as regras do projeto, use branches e diretórios distintos (Git worktree ou clones separados), com ownership de arquivos definido. Não crie worktrees automaticamente onde houver restrição; se não houver isolamento, trabalhe em sequência.
- Não faça rebase, reset destrutivo, force-push, descarte de arquivos ou mudança de branch com alterações alheias sem autorização. Verifique o diff antes de commit e coordene conflitos com o mantenedor.
- Ao trocar de agente, registre um resumo em PT-BR: projeto, branch/commit, objetivo, arquivos alterados, decisões, testes executados/resultado, testes não executados/motivo, riscos, PR e próximo passo. Não copie logs brutos, segredos, dados de clientes, configurações reais ou material proprietário para serviços não autorizados.
- Valide no ambiente correto: versões do runtime, dependências, acesso ao Docker ou banco de teste e comandos oficiais do projeto; não confunda revisão estática, CI e teste real. Se não conseguir executar um teste, diga por quê e deixe o teste pendente, sem alegar aprovação.
- Use dados sintéticos em desenvolvimento e revisão. Em repositórios públicos, não publique achados sensíveis, código proprietário não autorizado, evidências privadas, artefatos ou segredos. Faça esse diagnóstico localmente e use destino privado aprovado para publicação. Mantenha o escopo de acesso mínimo e preserve as licenças de terceiros.
- Este fluxo é orientação de trabalho, não um mecanismo de controle de acesso ou certificação. Confirme em sessão nova que cada agente leu as instruções efetivas do checkout; se houver override, instruções aninhadas ou conflito, preserve os requisitos mais restritivos e solicite esclarecimento quando necessário.
