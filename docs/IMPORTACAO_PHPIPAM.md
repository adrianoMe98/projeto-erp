# Importar uma exportação do phpIPAM

No ERP Next.js/Supabase, um administrador abre **IPAM → Importar phpIPAM**
e informa o XLS de endereços. O TXT de hosts é opcional. Em **Ler abas do XLS**,
selecione uma aba e o cliente de destino no ERP. Em **Gerar prévia**, o ERP
confere a hierarquia, a disponibilidade dos endereços e a compatibilidade
com o cadastro do cliente. Em seguida, **Confirmar importação** aplica o lote
em uma transação.

Cada lote usa uma aba e a tabela padrão de um cliente. O nome da aba ajuda
a identificar o cliente que deve receber o lote. Cadastre os clientes no ERP
e confirme manualmente a associação. Os blocos
IPv4 e IPv6 formam a hierarquia pela relação de contenção. Endereços vão ao
bloco mais específico e registros já presentes no destino são preservados.
A planilha fornece VLANs identificadas nos títulos, descrições, hostname,
MAC, responsável e notas. A tag Reserved vira uma reserva no ERP. Tags como
DHCP, nomes de dispositivos e portas são preservados nas observações. O TXT
complementa hostnames e aliases. IPs do TXT que pertencem a outras abas
ficam para seus respectivos lotes. IPs que aparecem em redes de mais de uma
aba precisam de revisão e o TXT não é usado para complementar seus dados.
O fluxo cadastra o IPAM e as VLANs. Cadastros
de equipamentos e políticas DHCP seguem seus fluxos próprios.

Se o TXT contiver IPs sem bloco, revise a planilha antes de confirmar.
Endereços duplicados com os mesmos dados são consolidados no bloco mais específico.
Prefixos duplicados ou endereços com dados divergentes exigem revisão no phpIPAM.
Caso uma hierarquia existente seja incompatível, o banco rejeita o lote
inteiro. Uma repetição preserva os campos de registros encontrados e
inclui somente os novos.

O XLS deve ter até 2 MiB e o TXT até 256 KiB. Cada lote admite até 2.000
blocos e 5.000 endereços. Os arquivos são analisados pelo ERP durante a
requisição. Os campos validados entram no banco após confirmação. Preserve
os arquivos originais em diretório privado e confira a empresa antes da
importação, pois os registros seguem a visibilidade do IPAM desse cliente.

O IPAM exige a migration `20261229000000_ipam_importacao_phpipam.sql`.
Valide primeiro em homologação e faça backup antes da aplicação de um lote
real. Use a prévia para interromper sem alterar o banco. Caso seja preciso
reverter uma importação já confirmada, use o restore planejado para a
instalação, com revisão das alterações posteriores ao backup.

## Pré-cadastrar clientes

Abra **Clientes → Importar clientes** e envie um JSON com nome fantasia
e endereço cadastral. Cada pré-cadastro começa inativo e aparece como
**Cadastro pendente** na carteira. Para concluir, edite o cliente e informe
o CNPJ e o contato principal. Os pré-cadastros já aparecem na seleção do
IPAM. Um nome já cadastrado é preservado.

```json
[
  { "nome_fantasia": "Empresa de teste", "endereco": "Endereço de teste" }
]
```

O arquivo aceita até 300 clientes e 300 kB. Guarde a exportação original e
a lista de pré-cadastros em diretório privado. O ERP mantém os registros
confirmados na carteira conforme as permissões vigentes.


## Validação da revisão

- A leitura local dos dois arquivos fornecidos encontrou 470 blocos, 32
  endereços únicos e seis VLANs. As 26 linhas úteis do TXT correspondem a
  25 IPs distintos já presentes no XLS. Uma duplicata na planilha foi
  consolidada e nenhum endereço do TXT ficou fora dos blocos.
- `npm run check` verificou tipos, 73 testes e o build do Next.js.
- O fluxo HTTP do Next.js verificou o acesso de administrador, a prévia e a
  confirmação com XLS e TXT fictícios e o Supabase simulado. A verificação HTTP também cobriu pré-cadastro e seleção de abas. A revisão visual
  em navegador ficou pendente por falha de DNS no download do Chromium.
- A suíte pgTAP passou em 302 verificações no PostgreSQL 17 descartável,
  com dados fictícios e um fixture local do Auth. As 15 verificações da
  importação cobrem acesso administrativo, prévia sem gravação, confirmação,
  hierarquia, isolamento, repetição e reversão do lote com conflito.

A validação com os arquivos reais conferiu a leitura e a conciliação. A
gravação dos dados reais exige a escolha de um cliente e a conferência da
prévia na instalação de destino.
