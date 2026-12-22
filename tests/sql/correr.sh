#!/usr/bin/env bash
# Uso: tests/sql/correr.sh  (necesita un PostgreSQL 15 o superior accesible con las variables PG* habituales)
set -euo pipefail
cd "$(dirname "$0")/../.."
base="balcon_prueba_$$"; createdb "$base"; trap 'dropdb --if-exists --force "$base"' EXIT
sql() { psql -X -q -v ON_ERROR_STOP=1 -d "$base" "$@"; }
sql -f tests/sql/supabase-simulado.sql
for archivo in setup upgrade-public-work upgrade-work-delete notifications plataforma plataforma; do sql -f "supabase/$archivo.sql" 2>&1 | grep -v NOTICE || true; done
sql -f tests/sql/plataforma.test.sql 2>&1 | grep -E 'FALLA|ERROR|TODO BIEN|ok:' | sed 's/.*NOTICE:  //'
# Lo que publica el editor cumple las reglas de la base.
node --input-type=module -e "import{readSite,writeDocument}from'./app/model/site.js';const j=JSON.stringify(writeDocument(null,readSite(null)));console.log('select set_config(\$\$test.uid\$\$,\$\$00000000-0000-0000-0000-00000000000a\$\$,false); select public.publish_site((select revision from public.cms_site where id=1),\$doc\$'+j+'\$doc\$::jsonb)->>\$\$revision\$\$;')" | sql -At >/dev/null && echo "ok: el editor publica en la base"
# Veinte cuentas intentan el mismo QR al mismo tiempo: solo una puede ganar.
sql -c "insert into auth.users(id,email,email_confirmed_at) select ('11111111-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'c'||n||'@ejemplo.com',now() from generate_series(1,20) n;" >/dev/null
codigo=$(sql -At -c "select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);" -c "select public.admin_create_offer('Carrera','suscripcion',12,'','',now()+interval '1 day',1)#>>'{codes,0,code}'" | tail -1)
for n in $(seq 1 20); do sql -At -c "select set_config('test.uid','11111111-0000-0000-0000-$(printf %012d "$n")',false);" -c "select public.redeem_offer('$codigo')->>'ok'" | tail -1 & done | sort | uniq -c | tee /tmp/carrera.$$
grep -qE '^ *1 true' /tmp/carrera.$$ && echo "ok: veinte canjes simultáneos, un solo ganador"
