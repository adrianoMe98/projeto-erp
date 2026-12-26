# Governança de engenharia — Padrão Adriano v1.0

Adotado no ERP em 22 de dezembro de 2026. Aplica-se a pessoas e agentes que
trabalham no legado Django, na reescrita Next.js e Supabase, nas integrações
e na operação dos ambientes.

## Responsabilidade e autoria

- Adriano de Lima Alves (@adrianoMe98) é o desenvolvedor responsável e mantenedor
  das contribuições próprias deste repositório. O desenvolvimento assistido por
  IA passa por revisão humana.
- Preserve autores, marcas, avisos de copyright, licenças e créditos de
  terceiros. Confirme titularidade e responsabilidades contratuais em trabalhos
  de clientes ou em colaboração. Atribua a Adriano apenas suas contribuições.
- Papéis como controlador, operador, encarregado de dados, responsável legal e
  responsável técnico formalmente habilitado são verificados separadamente da
  função de mantenedor.

## Legalidade, privacidade e proteção de dados

- Antes de implementar, identifique a jurisdição e as normas relevantes. Para
  este ERP, comece pelo Brasil. Verifique a LGPD e os atos da ANPD, o Marco
  Civil, a Lei do Software, os direitos autorais, o CDC e as normas da ANATEL
  conforme o caso. Considere o GDPR e outras normas estrangeiras quando
  aplicáveis. Consulte fontes oficiais vigentes e registre dúvidas para o
  responsável validar.
- Adote privacidade e segurança desde a concepção e por padrão. Para cada
  tratamento relevante, documente finalidade, categorias, base legal, controlador,
  operador, destinatários, retenção, descarte, atendimento aos titulares e
  transferências internacionais. Valide a base legal de cada finalidade.
  A autorização de um canal de mensagens, por si só, é insuficiente para definir
  a base legal de todo o tratamento.
- Colete o mínimo necessário, limite a retenção e preveja meios proporcionais
  de consulta, correção, eliminação quando cabível e atendimento a solicitações.
  Preserve o que estiver sujeito a retenção legal ou contratual.
- Use dados sintéticos ou efetivamente anonimizados em testes, exemplos, prompts,
  artefatos de CI e serviços de IA externos. Trate dados pseudonimizados como
  potencialmente identificáveis. Uso de dados pessoais, logs reais, backups
  ou credenciais de produção nesses destinos exige autorização e avaliação de
  proteção de dados.
- Registre e avalie mudanças antes de incluir rastreamento, telemetria, coleta,
  gravações ou integrações externas. Considere dados sensíveis e riscos para
  crianças e adolescentes quando pertinentes.
- Descreva conformidade, certificação, homologação e resultados com base em
  evidências verificáveis. Preveja revisão independente quando necessária.

## Segurança e qualidade

- Aplique menor privilégio, isolamento entre ambientes e organizações,
  autenticação e autorização no servidor, validação de entradas e proteção de
  sessões. Use criptografia em trânsito e em repouso de acordo com o risco.
  Armazene e rotacione segredos de forma segura e mantenha dependências
  atualizadas.
- Mantenha senhas, tokens, chaves privadas, arquivos `.env` reais, dados de
  clientes, dumps, backups e logs sensíveis fora do Git. Use modelos sem
  segredos. Evite dados pessoais e segredos nos logs e restrinja acesso e
  retenção.
- Revise ameaças, vulnerabilidades, licenças e integridade da cadeia de
  suprimentos. Use OWASP ASVS, OWASP Top 10, ISO/IEC 27001 e ISO/IEC 27701
  conforme o contexto. Considere WCAG nos fluxos de interface.
- Preserve dados e use migrações reversíveis quando viável. Confira backups
  por meio de ensaio de restauração e preveja recuperação. Alterações em
  produção, envios externos, ações irreversíveis e mudanças de permissões
  críticas exigem autorização explícita.
- Em incidentes, contenha o impacto, preserve evidências com acesso restrito
  e informe o responsável por canal privado. Avalie impactos e obrigações de
  notificação conforme as normas vigentes e o papel de cada agente. Mantenha
  detalhes sensíveis fora de issues públicas. [Orientações de incidentes da ANPD](https://www.gov.br/anpd/pt-br/anpd/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis)

## Entrega e revisão

1. Leia o [AGENTS.md](../AGENTS.md) e as instruções do diretório afetado. Trabalhe
   em alterações pequenas e revisáveis, em branch e PR. Preserve as convenções
   locais. Em caso de divergência, registre-a e solicite revisão antes de
   desconsiderar a regra. Pause a parte afetada se houver conflito de segurança
   ou requisito legal.
2. Ao propor uma versão, execute os testes pertinentes e registre resultados,
   ambiente, versão testada, falhas, testes pendentes, aprovações e riscos no
   [modelo de PR](../.github/pull_request_template.md). Revise segurança,
   privacidade, dependências e licenças, dados nos logs e artefatos, isolamento,
   acessibilidade quando pertinente e documentação. Vincule a reversão ou
   restauração quando a mudança afetar dados ou operação.
3. Respeite as verificações e os controles do projeto. Bloqueie a publicação se
   houver segredo exposto, violação de acesso, vulnerabilidade crítica sem
   mitigação ou lacuna legal relevante sem tratamento aprovado.
4. Aprovação, merge, implantação e publicação de uma versão dependem de
   autorização do mantenedor e dos controles de mudança do projeto. A adoção
   deste padrão não concede autorização para ações externas, merge ou deploy.

## Referências oficiais

- Brasil — [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm), [ANPD](https://www.gov.br/anpd/), [Marco Civil da Internet](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm), [Lei do Software](https://www.planalto.gov.br/ccivil_03/leis/l9609.htm), [Lei de Direitos Autorais](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm) e [CDC](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm).
- Telecomunicações — [legislação da ANATEL](https://informacoes.anatel.gov.br/legislacao/).
- União Europeia, se aplicável — [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj).
- Segurança e acessibilidade — [OWASP ASVS](https://asvs.owasp.org/), [OWASP Top 10](https://owasp.org/projects/top-ten), [ISO/IEC 27001](https://www.iso.org/standard/27001), [ISO/IEC 27701](https://www.iso.org/standard/27701) e [WCAG](https://www.w3.org/WAI/standards-guidelines/wcag/).
