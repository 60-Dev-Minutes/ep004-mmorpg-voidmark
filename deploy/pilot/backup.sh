#!/bin/sh
set -eu
umask 077
cd /var/backups/voidmark
file="pilot-$(date -u +%Y%m%d-%H%M%S).dump"
trap 'rm -f "$file.tmp"' EXIT
runuser -u voidmark -- pg_dump -p 5441 -Fc voidmark > "$file.tmp"
pg_restore -l "$file.tmp" >/dev/null
mv "$file.tmp" "$file"
find . -maxdepth 1 -type f -name 'pilot-*.dump' -mmin +2880 -delete
