#!/bin/sh
set -eu

: "${ERP_BACKUP_PROJETO:?Informe o project_id do Supabase local}"
: "${ERP_BACKUP_DESTINO:?Informe o diretório privado de backup}"
case "$ERP_BACKUP_PROJETO" in
  *[!a-z0-9-]*|-*) echo "Identificador de projeto inválido." >&2; exit 2 ;;
esac
case "$ERP_BACKUP_DESTINO" in
  /*) ;;
  *) echo "Informe um caminho absoluto para o destino." >&2; exit 2 ;;
esac

umask 077
mkdir -p -- "$ERP_BACKUP_DESTINO"
cd -- "$ERP_BACKUP_DESTINO"
exec 9>".erp-${ERP_BACKUP_PROJETO}.lock"
flock -n 9 || { echo "Já existe um backup em andamento para este projeto." >&2; exit 75; }

banco="supabase_db_$ERP_BACKUP_PROJETO"
storage="supabase_storage_$ERP_BACKUP_PROJETO"
estagio=$(mktemp -d ".supabase-${ERP_BACKUP_PROJETO}.XXXXXXXX")
trap 'if [ -n "$estagio" ]; then rm -rf -- "$estagio"; fi' EXIT
trap 'exit 1' HUP INT TERM

marca_storage() {
  docker exec "$banco" psql -U postgres -d postgres -Atq -v ON_ERROR_STOP=1 \
    -c "select md5(coalesce(string_agg(to_jsonb(o)::text,E'\\n' order by id),'')) from storage.objects o"
}

antes=$(marca_storage)
docker inspect --format '{{.Config.Image}}' "$banco" > "$estagio/imagem.txt"
docker exec "$banco" pg_dump -U postgres -d postgres -Fc > "$estagio/banco.dump"
docker exec "$storage" tar -C /mnt -cf - . > "$estagio/arquivos.tar"
depois=$(marca_storage)
if [ -z "$antes" ] || [ "$antes" != "$depois" ]; then
  echo "Os metadados de arquivos mudaram durante a cópia. Tente em um período de manutenção." >&2
  exit 1
fi
docker exec -i "$banco" pg_restore --list < "$estagio/banco.dump" > /dev/null
tar -tf "$estagio/arquivos.tar" > /dev/null
(
  cd -- "$estagio"
  sha256sum banco.dump arquivos.tar imagem.txt > SHA256SUMS
  sha256sum -c SHA256SUMS
)
dia=$(date -u +%Y%m%dT%H%M%SZ)
entrega="supabase-${ERP_BACKUP_PROJETO}-$dia-${estagio##*.}"
mv -T -- "$estagio" "$entrega"
estagio=
printf 'Backup verificado em %s/%s\n' "$ERP_BACKUP_DESTINO" "$entrega"
