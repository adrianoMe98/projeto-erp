# Homologação do ERP com Supabase

A VM de desenvolvimento usa a porta 3001 para o ERP, 54321 para a API Supabase
e 54322 para o PostgreSQL do projeto local `erp-rewrite`. Teste com duas empresas
fictícias e contas separadas de administrador, operador e cliente. Use os temas
claro e escuro e repita os fluxos principais no celular.

| Módulo | O que conferir |
| --- | --- |
| Acesso e portal | Entre com cada papel. Convide uma conta, defina a primeira senha pelo e-mail de teste, recupere a senha e tente reutilizar o link. Vincule uma conta pendente, desative-a com uma sessão aberta e confira o bloqueio ao atualizar a página. |
| Clientes | Cadastre, busque, edite e desative uma empresa. Confirme que cada cliente consulta somente o próprio cadastro e que os dados contratuais do representante ficam com a equipe. |
| Chamados e horas | Abra um chamado como cliente. Como equipe, vincule um equipamento da empresa, inicie, pause e retome o cronômetro. Atualize a aba para conferir a continuidade. Conclua, confira um único apontamento e compare o saldo mensal com a franquia e o total lançado. |
| IPAM | Cadastre equipamento, VLANs em lote, seção e VRF. Crie redes IPv4 e IPv6, simule e aplique subdivisão, consulte mapa e próximo IP livre. Reserve ou desative um endereço e veja se ele permanece ocupado. Confirme o histórico e o modo somente leitura do cliente. |
| Financeiro e contratos | Configure mensalidade e vencimento. Cadastre um lançamento e dê baixa. Crie uma minuta com variáveis, imprima em A4, anexe um PDF e baixe-o com a conta do cliente correto. Confira que outra empresa não consegue abrir o arquivo. |
| CGNAT | Gere os scripts RouterOS 6/7, iptables e nftables e confira a distribuição de portas no PDF. Libere e revogue o PDF para o cliente. Use um roteador dedicado para a aplicação manual das regras RouterOS. |
| Pix simulado | Gere um QR Code de um lançamento em aberto. Confira o rótulo de simulação, confirme a cobrança e verifique a baixa. Reenvie o mesmo evento com token de teste para verificar a idempotência. |
| Operação | Consulte `/health`, confira a versão das migrations e siga o ensaio de recuperação com um cadastro e um PDF fictícios. |

## Iniciar, verificar e parar

Use Node.js 22 ou superior e as dependências de `web/package-lock.json`. Os
comandos de Supabase abaixo partem da raiz. Na VM, após configurar o SMTP
de teste, use a cópia privada `web/.env.homologacao` como `--workdir` ao
reiniciar o Supabase.

```sh
web/node_modules/.bin/supabase start
web/node_modules/.bin/supabase migration list --local
web/node_modules/.bin/supabase migration up --local

cd web
npm run build
npm run start -- --port 3001
```

Confira o destino local antes de aplicar migrations. Faça um backup antes da
atualização. Para validar o serviço a partir da VM, execute:

```sh
curl --fail http://127.0.0.1:3001/health
```

O endpoint retorna HTTP 200 quando Auth e PostgreSQL via PostgREST respondem,
ou HTTP 503 com o componente indisponível. Para parar, encerre o frontend
com Ctrl+C no terminal em que foi iniciado. Se o Mailpit estiver conectado,
desconecte-o da rede privada antes de parar o Supabase. A parada preserva
os volumes. Execute os comandos de parada a partir da raiz:

```sh
docker network disconnect supabase_network_erp-rewrite erp-mailpit-local
web/node_modules/.bin/supabase stop --project-id erp-rewrite
```

Ao reiniciar com a configuração privada, refaça o vínculo do Mailpit conforme
a seção a seguir.
O rollback do frontend carrega o build anterior. A recuperação do banco é
um procedimento separado, ensaiado abaixo.

## Convites e recuperação por e-mail

Em **Usuários**, o administrador convida contas ou vincula perfis a contas existentes.
Em **Esqueci minha senha**, qualquer conta pode pedir um link de recuperação.
O link permite definir a senha uma vez. Use e-mails `@example.test` para estes testes.

Na VM, encaminhe TCP 54324 pelo painel **Portas** do VS Code ou por SSH com
`-L 54324:127.0.0.1:54324`. Abra `http://127.0.0.1:54324` para ler os e-mails
capturados pelo Mailpit. A caixa de testes fica no loopback da VM. O SMTP
escuta na rede Docker privada e entrega mensagens somente na caixa de testes.

Para reproduzir essa configuração em outra VM, copie `supabase/config.toml`,
`supabase/migrations` e `supabase/templates` para a subpasta `supabase/` de
um diretório privado e use-o como `--workdir`. Os dois HTML montados no Kong
devem estar legíveis para o processo do container (`chmod 644 supabase/templates/*.html`
na cópia privada). Mantenha o `project_id` da
instalação que deseja atualizar. Defina `auth.site_url` com a mesma origem
de `ERP_ORIGEM_PUBLICA`, incluindo a porta. Inclua a URL exata terminada
em `/login/redefinir` em `auth.additional_redirect_urls`. Configure
`ERP_AUTH_ADMIN_KEY` com a
chave de serviço do mesmo Supabase no ambiente do servidor Next.js.

Na cópia privada do TOML, habilite `[local_smtp]` com `enabled = true` e
`port = 54362`. Na VM, a caixa criada pelo CLI é substituída por uma caixa
com porta publicada somente em loopback. Após iniciar o Supabase com a cópia
privada, faça a troca antes de voltar a emitir mensagens:

```sh
smtp=supabase_inbucket_erp-rewrite
rede=supabase_network_erp-rewrite
imagem=$(docker inspect --format '{{.Config.Image}}' "$smtp")
docker stop "$smtp"
docker run -d --name erp-mailpit-local --network "$rede" --network-alias "$smtp" \
  --restart unless-stopped -p 127.0.0.1:54324:8025 -e MP_MAX_MESSAGES=100 "$imagem"
```

Se a caixa `erp-mailpit-local` já existir, reconecte o container existente com
`docker network connect --alias "$smtp" "$rede" erp-mailpit-local` no lugar de
executar outro `docker run`. Confira a associação com `docker port erp-mailpit-local`.

Para outro ambiente, configure a origem HTTPS, a lista de redirecionamentos,
os templates de convite/recuperação e um SMTP próprio do ambiente.
[Templates do Supabase Auth](https://supabase.com/docs/guides/auth/auth-email-templates).
[Configuração do Mailpit em Docker](https://mailpit.axllent.org/docs/install/docker/).

## Backup e recuperação

Pause as operações que escrevem no ambiente de origem, inclusive o frontend
e integrações. Confirme os containers e o ponto de montagem do Storage antes
de tirar uma cópia consistente do banco e dos arquivos:

```sh
umask 077
mkdir -p "$PWD/backups"
destino=$(mktemp -d "$PWD/backups/supabase-XXXXXXXX")
docker exec supabase_db_erp-rewrite pg_dump -U postgres -d postgres -Fc > "$destino/banco.dump"
docker exec supabase_storage_erp-rewrite tar -C /mnt -cf - . > "$destino/arquivos.tar"
(cd "$destino" && sha256sum banco.dump arquivos.tar > SHA256SUMS && sha256sum -c SHA256SUMS)
```

O dump inclui Auth, tabelas, políticas e metadados do Storage. Os bytes
dos PDFs ficam no arquivo separado. Guarde os dois arquivos e o manifesto
no mesmo local protegido. Registre a versão da imagem PostgreSQL junto à
cópia. [Backup e restauração do Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

Valide primeiro em um Supabase de laboratório, com outro `project_id`,
outras portas, a mesma versão PostgreSQL e papéis PostgreSQL equivalentes.
Selecione explicitamente o container de laboratório em `ERP_DB_LAB` e o
diretório de backup em `destino`. Criar um banco vazio separado permite
executar o ensaio sem sobrescrever o banco de origem ou o banco ativo do lab.

```sh
(cd "$destino" && sha256sum -c SHA256SUMS)
docker exec "$ERP_DB_LAB" psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
  -c 'create database erp_recuperado template template0'
docker exec -i "$ERP_DB_LAB" pg_restore -U supabase_admin -d erp_recuperado \
  --exit-on-error --single-transaction < "$destino/banco.dump"
arquivos=$(mktemp -d)
tar --no-same-owner -xf "$destino/arquivos.tar" -C "$arquivos"
```

Concilie as contagens de tabelas e versões das migrations. Cruze o contrato
com o objeto em `storage.objects` e compare o SHA-256 do arquivo recuperado,
incluindo sua versão no backend local do Storage. Confira Auth e o isolamento
RLS com duas identidades. Em uma recuperação completa, restaure esse conteúdo
no volume do Storage do destino com o serviço parado, preserve UID/GID do
volume e teste o download pela aplicação antes de reabrir o acesso.

O ensaio usou um cadastro, um perfil e um PDF sintéticos. Foram conferidos
os vínculos Auth → perfil → cliente → contrato → Storage, os bytes do PDF,
a migration de operação e a aplicação de RLS no banco recuperado.

## Planejar importação do Django

Exporte uma fixture em JSON de um Django de laboratório. Informe chaves
primárias comuns e inclua todos os objetos referenciados, inclusive contas
e vínculos de portal. A exportação pode conter hashes de senha e dados
pessoais. Restrinja os arquivos ao operador responsável.

```sh
umask 077
python scripts/planejar-importacao.py /caminho/privado/fixture.json \
  --origem legado-laboratorio > /caminho/privado/conciliacao.json
```

O relatório registra a contagem de origem, itens mapeados, pendências e erros
por entidade. Ele totaliza os valores por estado do lançamento e aponta
chaves duplicadas, referências ausentes e divergências de cliente e
valor em vínculos Pix. Use o mesmo identificador de origem em reexecuções
para obter os mesmos UUIDs no mapa. `mapeados` significa que os vínculos
checados pelo planejador conferem. Campos, regras de domínio, colisões com
registros no destino e SQL de carga exigem uma etapa adicional.

1. Confira os totais, as chaves, o histórico e a lista de outros modelos.
   Concilie os dados cadastrais com os dados contratuais separados e preserve
   ordem e hierarquia nas importações de IPAM. Revise snapshots, scripts e
   hashes CGNAT, referências antigas no histórico IPAM e templates de minuta.
   Conserve o histórico Pix para conciliação sem disparar eventos de baixa.
2. Para contas, resolva e-mails ausentes e duplicados, valide papel e empresa,
   provisione no Auth via convite e registre o novo UUID. Mantenha a condição
   de conta ativa/inativa e vincule o perfil usando o novo UUID. Os hashes de
   senha Django ficam na origem. Preserve login por e-mail no ERP novo.
3. Para anexos, inventarie cada PDF fora da fixture e compare tamanho, tipo
   e SHA-256. Use o caminho do cliente/contrato convertido no bucket privado
   e confira o download autorizado e o bloqueio entre empresas.
4. Antes da carga, fixe o destino, exporte uma cópia recuperável, ensaie em
   um destino vazio e compare contagens e valores antes/depois. Registre as
   exceções aprovadas e confira acesso, isolamento e downloads. A simulação
   é offline e não grava no ERP.
