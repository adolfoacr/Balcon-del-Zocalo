#!/usr/bin/env bash
# Uso: tests/sql/correr.sh  (necesita un PostgreSQL 15 o superior accesible con las variables PG* habituales)
set -euo pipefail
cd "$(dirname "$0")/../.."
base="balcon_prueba_$$"; createdb "$base"; trap 'dropdb --if-exists --force "$base"' EXIT
sql() { psql -X -q -v ON_ERROR_STOP=1 -d "$base" "$@"; }
sql -f tests/sql/supabase-simulado.sql
for archivo in setup upgrade-public-work upgrade-work-delete notifications plataforma tienda plataforma tienda; do sql -f "supabase/$archivo.sql" 2>&1 | grep -v NOTICE || true; done
sql -f tests/sql/plataforma.test.sql 2>&1 | grep -E 'FALLA|ERROR|TODO BIEN|ok:' | sed 's/.*NOTICE:  //'
sql -f tests/sql/tienda.test.sql 2>&1 | grep -E 'FALLA|ERROR|TODO BIEN|ok:' | sed 's/.*NOTICE:  //'
# Lo que publica el editor cumple las reglas de la base.
node --input-type=module -e "import{readSite,writeDocument}from'./app/model/site.js';const j=JSON.stringify(writeDocument(null,readSite(null)));console.log('select set_config(\$\$test.uid\$\$,\$\$00000000-0000-0000-0000-00000000000a\$\$,false); select public.publish_site((select revision from public.cms_site where id=1),\$doc\$'+j+'\$doc\$::jsonb)->>\$\$revision\$\$;')" | sql -At >/dev/null && echo "ok: el editor publica en la base"
# Veinte cuentas intentan el mismo QR al mismo tiempo: solo una puede ganar.
sql -c "insert into auth.users(id,email,email_confirmed_at) select ('11111111-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'c'||n||'@ejemplo.com',now() from generate_series(1,20) n;" >/dev/null
codigo=$(sql -At -c "select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);" -c "select public.admin_create_offer('Carrera','suscripcion',12,'','',now()+interval '1 day',1)#>>'{codes,0,code}'" | tail -1)
for n in $(seq 1 20); do sql -At -c "select set_config('test.uid','11111111-0000-0000-0000-$(printf %012d "$n")',false);" -c "select public.redeem_offer('$codigo')->>'ok'" | tail -1 & done | sort | uniq -c | tee /tmp/carrera.$$
grep -qE '^ *1 true' /tmp/carrera.$$ && echo "ok: veinte canjes simultáneos, un solo ganador"
# Diez envíos simultáneos de la misma cuenta: solo entran tres.
for n in $(seq 1 10); do sql -c "select set_config('test.uid','11111111-0000-0000-0000-000000000001',false);" -c "select public.submit_work_with_visibility('Trabajo $n','research',repeat('Motivo ',5),repeat('Prueba $n ',9),'','{}','public')" >/dev/null 2>&1 & done; wait
[ "$(sql -At -c "select count(*) from public.work_submissions where author_id='11111111-0000-0000-0000-000000000001'")" = 3 ] && echo "ok: diez envíos simultáneos, entran tres" || { echo "FALLA: los envíos simultáneos se saltan el límite"; exit 1; }
# Lo que copia activar.html se puede volver a ejecutar mientras seis personas publican desde el panel, y si falla no deja nada a medias.
codigo=$(node --input-type=module -e "import{readFileSync as leer}from'node:fs';const archivos=leer('activar.html','utf8').match(/FILES = \[(.*?)\]/)[1].match(/\w[\w-]*/g);console.log(['begin;',...archivos.map((a)=>leer('supabase/'+a+'.sql','utf8')),'commit;'].join('\n\n'))")
if grep -qE '^(begin|commit);' supabase/*.sql; then echo "FALLA: un archivo de supabase/ abre o cierra su propia transacción"; exit 1; fi
publicar="begin; select public.is_site_admin(); select pg_sleep(0.03); select 1 from public.cms_site where id=1 for update; commit; select pg_sleep(0.05);"
personas=(); for n in $(seq 6); do (while :; do echo "$publicar"; done | sql >/dev/null 2>"/tmp/choque.$$.$n") & personas+=($!); done
sleep 0.5; for n in $(seq 6); do sql -c "$codigo" 2>&1 | grep ERROR && { echo "FALLA: el código choca con quien está publicando"; kill "${personas[@]}"; exit 1; }; done
kill "${personas[@]}" 2>/dev/null; wait "${personas[@]}" 2>/dev/null || true
if grep -h ERROR /tmp/choque.$$.*; then echo "FALLA: el código interrumpió a quien estaba publicando"; exit 1; fi
echo "ok: el código se ejecuta con gente publicando, sin choques"
sql -c "drop function public.delete_work(uuid)"; sql -c "${codigo%commit;*} select 1/0; commit;" >/dev/null 2>&1 || true
[ "$(sql -At -c "select to_regprocedure('public.delete_work(uuid)') is null")" = t ] && echo "ok: si el código falla, no queda nada a medias"
