-- Lo mínimo de Supabase para probar el SQL del proyecto en un PostgreSQL vacío.
do $$ begin
  if to_regrole('anon') is null then create role anon; create role authenticated; create role service_role bypassrls; end if;
end $$;
create schema auth; create schema storage;
grant usage on schema auth,storage,public to anon,authenticated,service_role;
create table auth.users(id uuid primary key default gen_random_uuid(),email text unique,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,created_at timestamptz default now(),metadata jsonb);
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to anon,authenticated;
-- Igual que en Supabase: lo que se crea en public nace abierto a todos hasta que el SQL del proyecto lo cierra.
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
