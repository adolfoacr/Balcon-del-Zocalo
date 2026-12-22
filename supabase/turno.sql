-- Espera a que nadie esté usando la base y la aparta mientras se aplica lo demás. Va primero y en la misma transacción.
-- Sin esto, quien publica desde el editor y este código pueden quedarse esperando el uno al otro (deadlock detected).
-- Cada intento aparta todas las tablas de una vez o ninguna, así que nunca detiene a nadie mientras espera.
do $$
declare tablas text;
begin
  select string_agg(format('%I.%I',schemaname,tablename),',' order by schemaname,tablename) into tablas from pg_tables
  where (schemaname='public' or (schemaname,tablename) in (('auth','users'),('storage','objects')))
    and has_table_privilege(format('%I.%I',schemaname,tablename),'UPDATE,DELETE,TRUNCATE');
  if tablas is null then return; end if;
  for intento in 1..150 loop
    begin execute 'lock table '||tablas||' in access exclusive mode nowait'; return; exception when lock_not_available then null; end;
    perform pg_sleep(0.1);
  end loop;
  raise exception 'La app está ocupada y no se cambió nada. Espera un minuto y vuelve a pulsar Run.';
end $$;
