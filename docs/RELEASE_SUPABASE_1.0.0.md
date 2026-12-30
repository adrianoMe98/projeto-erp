# ERP Supabase 1.0.0

Primeira versão de produção da linha Next.js/Supabase. A referência de
código é a tag local `erp-supabase-v1.0.0`. Esta versão reúne clientes,
chamados, IPAM, CGNAT, contratos, financeiro e as integrações documentadas
na linha Supabase. O versionamento histórico do pacote Django é separado.

A importação de clientes cria pré-cadastros inativos com nome e endereço.
O IPAM importa cada aba do phpIPAM para um cliente escolhido durante a
prévia e conserva os registros existentes. Consulte o
[guia de importação](IMPORTACAO_PHPIPAM.md).

## Preparação de implantação

1. Faça backup do banco e confirme o ambiente Supabase de destino.
2. Confirme as migrations pendentes. As alterações desta entrega são
   `20261229000000_ipam_importacao_phpipam.sql` e
   `20261229010000_clientes_pre_cadastro.sql`.
3. Construa o frontend a partir da tag e valide health, autenticação,
   IPAM e pré-cadastros antes de promover a imagem.
4. Cadastre e confirme os lotes de clientes e redes no ambiente de destino.
   Mantenha a importação separada da troca do código para facilitar a revisão.

A tag identifica o código da entrega. A promoção para um servidor de
produção depende da validação desse ambiente e de sua janela de mudança.

## Validação

- Next.js com Node 24 aprovado em verificação de tipos, 73 testes e build.
- PostgreSQL 17 descartável aprovado em 302 verificações pgTAP.
- Fluxos HTTP com XLS, TXT e JSON fictícios confirmaram acesso
  administrativo, pré-cadastro, isolamento por aba e confirmação do IPAM.
- Os dados reais dos clientes e das redes ficam nos arquivos privados.
  A seleção de destino e a confirmação da gravação fazem parte da operação.
