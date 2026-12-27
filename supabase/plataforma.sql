-- I+D Balcón · Plataforma: comunidad, reseñas, suscripción, ofertas con QR y contacto.
-- Ejecutar en Supabase > SQL Editor después de setup.sql, upgrade-public-work.sql y notifications.sql.
-- Se puede ejecutar más de una vez: no borra cuentas, contenido ni trabajos.
-- Regla general: ninguna tabla de este archivo se lee o escribe directo desde la app. Todo pasa por
-- funciones que comprueban quién llama. Los permisos de pago solo se escriben desde el servidor.

-- ───────────── Personas ─────────────
create table if not exists public.member_profiles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check(length(display_name)<=60),
  banned boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.member_marks(
  user_id uuid not null references auth.users(id) on delete cascade,
  target_kind text not null check(target_kind in('work','recipe')),
  target_id text not null check(length(target_id) between 1 and 120),
  mark text not null check(mark in('like','save')),
  created_at timestamptz not null default now(),
  primary key(user_id,target_kind,target_id,mark)
);
create index if not exists member_marks_target on public.member_marks(target_kind,target_id,mark);

create or replace function public.member_name(p_user uuid) returns text
language sql stable security definer set search_path='' as $$
  select coalesce((select nullif(trim(p.display_name),'') from public.member_profiles p where p.user_id=p_user),
    (select left(nullif(trim(u.raw_user_meta_data->>'full_name'),''),60) from auth.users u where u.id=p_user),'Participante');
$$;

-- Exige sesión, correo confirmado y que la cuenta no esté suspendida.
create or replace function public.require_member() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists(select 1 from auth.users where id=me and email_confirmed_at is not null) then
    raise exception 'confirmed_account_required' using errcode='42501';
  end if;
  if exists(select 1 from public.member_profiles where user_id=me and banned) then
    raise exception 'account_suspended' using errcode='42501';
  end if;
  return me;
end $$;
create or replace function public.require_admin() returns uuid
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_site_admin() then raise exception 'admin_required' using errcode='42501'; end if;
  return auth.uid();
end $$;

-- Un aviso que falla nunca debe impedir publicar, pagar o responder.
create or replace function public.notify_safe(p_audience text,p_recipient uuid,p_kind text,p_title text,p_body text,p_link text,p_actor uuid,p_key text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.notify_internal(p_audience,p_recipient,p_kind,p_title,p_body,p_link,'{}'::jsonb,p_actor,p_key);
exception when others then null;
end $$;

-- ───────────── Filtro de palabras ─────────────
create table if not exists public.banned_words(word text primary key check(length(word) between 2 and 40), created_at timestamptz not null default now());
-- «pinche», «huevos», «chile», «panocha», «mamón», «pito» y «rape» se omiten a propósito: son palabras de cocina.
insert into public.banned_words(word) values
 ('puto'),('puta'),('putito'),('putita'),('putazo'),('hijo de puta'),('hdp'),('pendejo'),('pendeja'),('pendejada'),('cabron'),('cabrona'),
 ('chingar'),('chingada'),('chingado'),('chingon'),('chingona'),('chinga'),('chingatumadre'),('verga'),('vergazo'),('mamada'),('mamona'),
 ('culero'),('culera'),('culo'),('ojete'),('joto'),('maricon'),('marica'),('mierda'),('coño'),('gilipollas'),('zorra'),('ramera'),
 ('imbecil'),('idiota'),('estupido'),('estupida'),('retrasado mental'),('malparido'),('gonorrea'),('perra'),('cogerte'),
 ('porno'),('pornografia'),('violarte'),('matarte'),('te voy a matar'),('suicidate'),('sudaca'),('negrata'),('indio pata rajada'),
 ('fuck'),('fucker'),('fucking'),('motherfucker'),('shit'),('bitch'),('asshole'),('cunt'),('nigger'),('faggot'),('whore'),('slut')
on conflict do nothing;

create or replace function public.plain_text(p text) returns text
language sql immutable set search_path='' as $$
  select translate(lower(coalesce(p,'')),'áàäâãéèëêíìïîóòöôõúùüû013457@$','aaaaaeeeeiiiiooooouuuuoieastas');
$$;
-- Devuelve la palabra encontrada o null. Resiste acentos, letras repetidas, números por letras y letras separadas.
create or replace function public.forbidden_word(p text) returns text
language plpgsql stable security definer set search_path='' as $$
declare whole text := public.plain_text(p); joined text; item record; pattern text;
begin
  joined := regexp_replace(whole,'(?<=(^|[^a-zñ])[a-zñ])[^a-zñ]+(?=[a-zñ]([^a-zñ]|$))','','g');
  for item in select word from public.banned_words loop
    pattern := '(^|[^a-zñ])'||replace(regexp_replace(public.plain_text(item.word),'([a-zñ])','\1+','g'),' ','[^a-zñ]+')||'(s|es)?([^a-zñ]|$)';
    if whole ~ pattern or joined ~ pattern then return item.word; end if;
  end loop;
  return null;
end $$;
create or replace function public.require_clean(p text) returns void
language plpgsql stable security definer set search_path='' as $$
begin
  if public.forbidden_word(p) is not null then raise exception 'forbidden_language' using errcode='22023'; end if;
end $$;

-- ───────────── Foro y reseñas ─────────────
create table if not exists public.forum_topics(
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  category text not null check(category in('general','tecnicas','ingredientes','aprovechamiento','presentaciones')),
  title text not null check(length(title) between 4 and 120),
  body text not null check(length(body) between 5 and 4000),
  pinned boolean not null default false, locked boolean not null default false, hidden boolean not null default false,
  reply_count integer not null default 0,
  created_at timestamptz not null default now(), last_activity timestamptz not null default now()
);
create index if not exists forum_topics_recent on public.forum_topics(pinned desc,last_activity desc) where not hidden;
create index if not exists forum_topics_author on public.forum_topics(author_id,created_at desc);
create table if not exists public.forum_replies(
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.forum_topics(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check(length(body) between 2 and 2000),
  hidden boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists forum_replies_topic on public.forum_replies(topic_id,created_at);
create index if not exists forum_replies_author on public.forum_replies(author_id,created_at desc);
create table if not exists public.site_reviews(
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null unique references auth.users(id) on delete cascade,
  rating smallint not null check(rating between 1 and 5),
  body text not null default '' check(length(body)<=600),
  hidden boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.work_submissions add column if not exists hidden boolean not null default false;
create table if not exists public.content_reports(
  id bigint generated always as identity primary key,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_kind text not null check(target_kind in('topic','reply','review','work')),
  target_id uuid not null,
  reason text not null check(reason in('ofensivo','acoso','spam','peligroso','otro')),
  detail text not null default '' check(length(detail)<=500),
  resolved boolean not null default false, created_at timestamptz not null default now(),
  unique(reporter_id,target_kind,target_id)
);
create table if not exists public.member_blocks(
  id uuid not null default gen_random_uuid() unique,
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(blocker_id,blocked_id), check(blocker_id<>blocked_id)
);

create or replace function public.content_author(p_kind text,p_id uuid) returns uuid
language sql stable security definer set search_path='' as $$
  select case p_kind
    when 'topic' then (select author_id from public.forum_topics where id=p_id)
    when 'reply' then (select author_id from public.forum_replies where id=p_id)
    when 'review' then (select author_id from public.site_reviews where id=p_id)
    when 'work' then (select author_id from public.work_submissions where id=p_id) end;
$$;
create or replace function public.i_blocked(p_author uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.member_blocks where blocker_id=auth.uid() and blocked_id=p_author);
$$;

create or replace function public.forum_list(p_category text default null,p_take integer default 20,p_skip integer default 0)
returns table(id uuid,category text,title text,body text,author_name text,mine boolean,pinned boolean,locked boolean,hidden boolean,reply_count integer,created_at timestamptz,last_activity timestamptz)
language sql stable security definer set search_path='' as $$
  select t.id,t.category,t.title,left(t.body,280),public.member_name(t.author_id),t.author_id is not distinct from auth.uid(),t.pinned,t.locked,t.hidden,t.reply_count,t.created_at,t.last_activity
  from public.forum_topics t
  where (not t.hidden or public.is_site_admin()) and (p_category is null or t.category=p_category) and not public.i_blocked(t.author_id)
  order by t.pinned desc,t.last_activity desc,t.id
  limit greatest(1,least(coalesce(p_take,20),50)) offset greatest(0,least(coalesce(p_skip,0),50000));
$$;
create or replace function public.forum_thread(p_topic uuid,p_take integer default 50,p_skip integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; admin boolean := public.is_site_admin();
begin
  select jsonb_build_object('id',t.id,'category',t.category,'title',t.title,'body',t.body,'author_name',public.member_name(t.author_id),
    'mine',t.author_id is not distinct from auth.uid(),'pinned',t.pinned,'locked',t.locked,'hidden',t.hidden,'reply_count',t.reply_count,'created_at',t.created_at)
  into result from public.forum_topics t where t.id=p_topic and (not t.hidden or admin) and not public.i_blocked(t.author_id);
  if result is null then raise exception 'content_not_found' using errcode='22023'; end if;
  return result||jsonb_build_object('replies',coalesce((select jsonb_agg(to_jsonb(x)) from (
    select r.id,r.body,public.member_name(r.author_id) author_name,r.author_id is not distinct from auth.uid() mine,r.hidden,r.created_at
    from public.forum_replies r where r.topic_id=p_topic and (not r.hidden or admin) and not public.i_blocked(r.author_id)
    order by r.created_at,r.id limit greatest(1,least(coalesce(p_take,50),100)) offset greatest(0,coalesce(p_skip,0))) x),'[]'::jsonb));
end $$;
create or replace function public.forum_post_topic(p_title text,p_body text,p_category text default 'general') returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_member(); new_id uuid; t text := trim(coalesce(p_title,'')); b text := trim(coalesce(p_body,''));
begin
  if length(t) not between 4 and 120 or length(b) not between 5 and 4000 or p_category is null
    or p_category not in('general','tecnicas','ingredientes','aprovechamiento','presentaciones') then raise exception 'invalid_post' using errcode='22023'; end if;
  perform public.require_clean(t||' . '||b);
  perform pg_advisory_xact_lock(hashtextextended('foro:'||me::text,0));
  if (select count(*) from public.forum_topics where author_id=me and created_at>now()-interval '1 day')>=5 then raise exception 'posting_too_fast' using errcode='22023'; end if;
  insert into public.forum_topics(author_id,title,body,category) values(me,t,b,p_category) returning id into new_id;
  return new_id;
end $$;
create or replace function public.forum_post_reply(p_topic uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_member(); new_id uuid; b text := trim(coalesce(p_body,'')); topic public.forum_topics;
begin
  if length(b) not between 2 and 2000 then raise exception 'invalid_post' using errcode='22023'; end if;
  perform public.require_clean(b);
  perform pg_advisory_xact_lock(hashtextextended('foro:'||me::text,0));
  if (select count(*) from public.forum_replies where author_id=me and created_at>now()-interval '10 minutes')>=15 then raise exception 'posting_too_fast' using errcode='22023'; end if;
  select * into topic from public.forum_topics where id=p_topic and not hidden for update;
  if topic.id is null then raise exception 'content_not_found' using errcode='22023'; end if;
  if topic.locked then raise exception 'topic_locked' using errcode='22023'; end if;
  insert into public.forum_replies(topic_id,author_id,body) values(p_topic,me,b) returning id into new_id;
  update public.forum_topics set reply_count=reply_count+1,last_activity=now() where id=p_topic;
  if topic.author_id<>me then
    begin -- el aviso lleva al tema; si falla, la respuesta se publica igual
      perform public.notify_internal('user',topic.author_id,'forum_reply',public.member_name(me)||' respondió a «'||left(topic.title,120)||'»',left(b,300),'#comunidad',jsonb_build_object('topic',p_topic),me,'reply:'||new_id);
    exception when others then null; end;
  end if;
  return new_id;
end $$;
create or replace function public.delete_content(p_kind text,p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); author uuid := public.content_author(p_kind,p_id); parent uuid;
begin
  if me is null or author is null or (author<>me and not public.is_site_admin()) then raise exception 'content_not_found' using errcode='42501'; end if;
  if p_kind='topic' then delete from public.forum_topics where id=p_id;
  elsif p_kind='reply' then
    delete from public.forum_replies where id=p_id returning topic_id into parent;
    update public.forum_topics set reply_count=greatest(0,reply_count-1) where id=parent;
  elsif p_kind='review' then delete from public.site_reviews where id=p_id;
  elsif p_kind='work' then delete from public.work_submissions where id=p_id;
  end if;
  update public.content_reports set resolved=true where target_kind=p_kind and target_id=p_id;
end $$;
-- Con tres reportes de personas distintas el contenido se oculta hasta que un administrador lo revise.
create or replace function public.report_content(p_kind text,p_id uuid,p_reason text,p_detail text default '') returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_member(); author uuid := public.content_author(p_kind,p_id); total integer;
begin
  if author is null or author=me then raise exception 'content_not_found' using errcode='22023'; end if;
  if p_reason is null or p_reason not in('ofensivo','acoso','spam','peligroso','otro') or length(coalesce(p_detail,''))>500 then raise exception 'invalid_post' using errcode='22023'; end if;
  if (select count(*) from public.content_reports where reporter_id=me and created_at>now()-interval '1 day')>=30 then raise exception 'posting_too_fast' using errcode='22023'; end if;
  insert into public.content_reports(reporter_id,target_kind,target_id,reason,detail) values(me,p_kind,p_id,p_reason,trim(coalesce(p_detail,''))) on conflict do nothing;
  select count(*) into total from public.content_reports where target_kind=p_kind and target_id=p_id and not resolved;
  if total>=3 then
    if p_kind='topic' then update public.forum_topics set hidden=true where id=p_id;
    elsif p_kind='reply' then update public.forum_replies set hidden=true where id=p_id;
    elsif p_kind='review' then update public.site_reviews set hidden=true where id=p_id;
    else update public.work_submissions set hidden=true where id=p_id; end if;
  end if;
  perform public.notify_safe('admins',null,'content_report','Nuevo reporte en la comunidad','Motivo: '||p_reason||'. Revísalo en Moderación.','#admin',me,'report:'||p_kind||':'||p_id||':'||me);
end $$;
create or replace function public.block_author(p_kind text,p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); author uuid := public.content_author(p_kind,p_id);
begin
  if me is null then raise exception 'confirmed_account_required' using errcode='42501'; end if;
  if author is null or author=me then raise exception 'content_not_found' using errcode='22023'; end if;
  insert into public.member_blocks(blocker_id,blocked_id) values(me,author) on conflict do nothing;
end $$;
create or replace function public.my_blocks() returns table(id uuid,name text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select b.id,public.member_name(b.blocked_id),b.created_at from public.member_blocks b where b.blocker_id=auth.uid() order by b.created_at desc;
$$;
create or replace function public.unblock_author(p_block uuid) returns void
language sql security definer set search_path='' as $$ delete from public.member_blocks where id=p_block and blocker_id=auth.uid(); $$;

create or replace function public.reviews_overview(p_take integer default 12,p_skip integer default 0,p_stars integer default null) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'count',(select count(*) from public.site_reviews where not hidden),
    'average',(select round(avg(rating),1) from public.site_reviews where not hidden),
    'stars',(select jsonb_object_agg(s,(select count(*) from public.site_reviews where rating=s and not hidden)) from generate_series(1,5) s),
    'mine',(select jsonb_build_object('id',id,'rating',rating,'hidden',hidden) from public.site_reviews where author_id=auth.uid()),
    'items',coalesce((select jsonb_agg(to_jsonb(x)) from (
      select r.id,r.rating,r.hidden,public.member_name(r.author_id) author_name,r.author_id is not distinct from auth.uid() mine,r.updated_at created_at
      from public.site_reviews r where not r.hidden and (p_stars is null or r.rating=p_stars) and not public.i_blocked(r.author_id)
      order by r.updated_at desc,r.id limit greatest(1,least(coalesce(p_take,12),50)) offset greatest(0,coalesce(p_skip,0))) x),'[]'::jsonb));
$$;
-- Las reseñas son solo estrellas. Se conserva p_body para no romper una versión abierta de la app, pero no se guarda.
create or replace function public.save_review(p_rating integer,p_body text default '') returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_member();
begin
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'invalid_post' using errcode='22023'; end if;
  insert into public.site_reviews(author_id,rating) values(me,p_rating)
  on conflict(author_id) do update set rating=excluded.rating,body='',updated_at=now();
end $$;

-- ───────────── Trabajos: límites y aprobación ─────────────
-- Un trabajo solo se ve en Comunidad si su autor lo hizo público Y un administrador lo aprobó. Los que ya existían también esperan aprobación.
-- Nada de esto depende de la pantalla: lo exigen un disparador en la tabla y las reglas de los archivos.
alter table public.work_submissions add column if not exists approval text not null default 'pending' check(approval in('pending','approved','rejected')),
  add column if not exists approval_note text not null default '' check(length(approval_note)<=500),
  add column if not exists approved_by uuid references auth.users(id) on delete set null, add column if not exists approved_at timestamptz;
create index if not exists work_waiting on public.work_submissions(created_at) where approval='pending' and visibility='public';
-- Cuenta los envíos aparte: borrar un trabajo no devuelve el lugar.
create table if not exists public.work_submission_log(
  id bigint generated always as identity primary key,
  author_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists work_submission_log_author on public.work_submission_log(author_id,created_at desc);
insert into public.work_submission_log(author_id,created_at) select author_id,created_at from public.work_submissions where not exists(select 1 from public.work_submission_log);

-- Límites por cuenta: 3 trabajos al día, 10 cada 30 días y 3 esperando aprobación. El equipo no tiene límite.
-- Si cambian estos números, cambia también los textos de app/services/errors.js y app/views/community.js.
create or replace function public.work_limit(p_author uuid,p_new boolean,p_public boolean) returns text
language sql stable security definer set search_path='' as $$
  select case
    when exists(select 1 from public.cms_admins where user_id=p_author) then null
    when p_new and (select count(*) from public.work_submission_log where author_id=p_author and created_at>now()-interval '1 day')>=3 then 'daily_submission_limit'
    when p_new and (select count(*) from public.work_submission_log where author_id=p_author and created_at>now()-interval '30 days')>=10 then 'monthly_submission_limit'
    when p_public and (select count(*) from public.work_submissions where author_id=p_author and visibility='public' and approval='pending')>=3 then 'pending_submission_limit' end;
$$;
-- La app pregunta antes de subir los archivos. Devuelve el motivo por el que no se puede enviar, o null.
create or replace function public.work_quota(p_public boolean default true) returns text
language plpgsql stable security definer set search_path='' as $$ begin return public.work_limit(public.require_member(),true,coalesce(p_public,true)); end $$;
create or replace function public.guard_work() returns trigger
language plpgsql security definer set search_path='' as $$
declare reason text; asks_public boolean := new.visibility='public' and new.approval='pending';
begin
  if tg_op='UPDATE' and (new.visibility<>'public' or old.visibility='public') then return new; end if;
  if exists(select 1 from public.member_profiles where user_id=new.author_id and banned) then raise exception 'account_suspended' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('trabajo:'||new.author_id::text,0));
  if tg_op='INSERT' then
    new.approval := 'pending'; new.approval_note := ''; new.approved_by := null; new.approved_at := null; asks_public := new.visibility='public';
    perform public.require_clean(new.title||' . '||new.summary||' . '||new.body);
    if exists(select 1 from public.work_submissions where author_id=new.author_id and body=new.body) then raise exception 'duplicate_submission' using errcode='22023'; end if;
  end if;
  reason := public.work_limit(new.author_id,tg_op='INSERT',asks_public);
  if reason is not null then raise exception '%',reason using errcode='22023'; end if;
  if tg_op='INSERT' then insert into public.work_submission_log(author_id) values(new.author_id); end if;
  return new;
end $$;
drop trigger if exists balcon_guard_work on public.work_submissions;
create trigger balcon_guard_work before insert or update of visibility on public.work_submissions for each row execute function public.guard_work();
-- Aprueba o rechaza. Rechazar uno ya publicado lo retira.
create or replace function public.admin_review_work(p_id uuid,p_decision text,p_note text default '') returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_admin(); w public.work_submissions; note text := trim(coalesce(p_note,''));
begin
  if p_decision is null or p_decision not in('approved','rejected') or length(note)>500 then raise exception 'invalid_review' using errcode='22023'; end if;
  update public.work_submissions set approval=p_decision,approval_note=case when p_decision='rejected' then note else '' end,approved_by=me,approved_at=now() where id=p_id returning * into w;
  if w.id is null then raise exception 'content_not_found' using errcode='22023'; end if;
  if w.visibility='public' then
    perform public.notify_safe('user',w.author_id,'work_approval',case p_decision when 'approved' then 'Publicamos «' else 'No publicamos «' end||left(w.title,140)||'»',
      case when p_decision='approved' then 'Ya se ve en Comunidad.' when note<>'' then note else 'No cumple las normas de la comunidad.' end,'#comparte',me,'approval:'||w.id||':'||extract(epoch from w.approved_at));
  end if;
end $$;
-- Archivos: solo en la carpeta propia, hasta 12 al día y 100 MB por cuenta. Un archivo que ya pertenece a un trabajo no se puede
-- reemplazar: si no, alguien cambiaría la foto después de la aprobación.
create or replace function public.can_add_work_file(p_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null)
    and not exists(select 1 from public.member_profiles where user_id=auth.uid() and banned)
    and p_name ~ ('^'||auth.uid()::text||'/[a-z0-9-]+\.(pdf|docx|jpg|png|webp)$')
    and not exists(select 1 from public.work_submissions where p_name=any(attachment_paths))
    and (public.is_site_admin() or (select count(*) filter(where created_at>now()-interval '1 day')<12 and coalesce(sum((metadata->>'size')::bigint),0)<104857600
      from storage.objects where bucket_id='work-files' and name like auth.uid()::text||'/%'));
$$;
drop policy if exists work_files_upload_guard on storage.objects;
create policy work_files_upload_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'work-files' or public.can_add_work_file(name));

-- ───────────── Trabajos: me gusta, guardados y filtros ─────────────
create or replace function public.public_works(take integer default 20,skip integer default 0)
returns table(id uuid,title text,kind text,summary text,body text,reference_url text,attachment_paths text[],author_name text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select w.id,w.title,w.kind,w.summary,w.body,w.reference_url,w.attachment_paths,w.author_name,w.created_at
 from public.work_submissions w where w.visibility='public' and w.approval='approved' and not w.hidden order by w.created_at desc,w.id
 limit greatest(1,least(coalesce(take,20),50)) offset greatest(0,least(coalesce(skip,0),50000));
$$;
create or replace function public.is_public_work_file(file_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.work_submissions where visibility='public' and approval='approved' and not hidden and file_path=any(attachment_paths));
$$;
create or replace function public.community_works(p_filter text default 'recent',p_kind text default null,p_take integer default 20,p_skip integer default 0)
returns table(id uuid,title text,kind text,summary text,body text,reference_url text,attachment_paths text[],author_name text,created_at timestamptz,likes bigint,liked boolean,saved boolean,mine boolean,selected boolean)
language sql stable security definer set search_path='' as $$
  select w.id,w.title,w.kind,w.summary,w.body,w.reference_url,w.attachment_paths,w.author_name,w.created_at,
    (select count(*) from public.member_marks m where m.target_kind='work' and m.target_id=w.id::text and m.mark='like') likes,
    exists(select 1 from public.member_marks m where m.user_id=auth.uid() and m.target_kind='work' and m.target_id=w.id::text and m.mark='like'),
    exists(select 1 from public.member_marks m where m.user_id=auth.uid() and m.target_kind='work' and m.target_id=w.id::text and m.mark='save'),
    w.author_id is not distinct from auth.uid(),w.status='selected'
  from public.work_submissions w
  where w.visibility='public' and w.approval='approved' and not w.hidden and not public.i_blocked(w.author_id) and (p_kind is null or w.kind=p_kind)
    and (p_filter not in('liked','saved') or exists(select 1 from public.member_marks m where m.user_id=auth.uid() and m.target_kind='work' and m.target_id=w.id::text and m.mark=case p_filter when 'liked' then 'like' else 'save' end))
  order by case when p_filter='popular' then (select count(*) from public.member_marks m where m.target_kind='work' and m.target_id=w.id::text and m.mark='like') else 0 end desc,w.created_at desc,w.id
  limit greatest(1,least(coalesce(p_take,20),50)) offset greatest(0,least(coalesce(p_skip,0),50000));
$$;
create or replace function public.set_mark(p_kind text,p_id text,p_mark text,p_on boolean) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_member();
begin
  if p_on then
    if (select count(*) from public.member_marks where user_id=me)>=3000 then raise exception 'posting_too_fast' using errcode='22023'; end if;
    insert into public.member_marks(user_id,target_kind,target_id,mark) values(me,p_kind,p_id,p_mark) on conflict do nothing;
  else delete from public.member_marks where user_id=me and target_kind=p_kind and target_id=p_id and mark=p_mark; end if;
end $$;

-- ───────────── Productos y permisos de acceso ─────────────
create table if not exists public.products(
  id text primary key check(id ~ '^[a-z0-9-]{2,60}$'),
  kind text not null check(kind in('month','year','item')),
  name text not null check(length(name) between 2 and 80),
  description text not null default '' check(length(description)<=400),
  price_cents integer check(price_cents is null or price_cents between 1000 and 10000000),
  currency text not null default 'mxn' check(currency ~ '^[a-z]{3}$'),
  apple_product_id text not null default '',
  active boolean not null default true, position integer not null default 0, updated_at timestamptz not null default now()
);
insert into public.products(id,kind,name,description,position) values
 ('suscripcion-anual','year','Suscripción anual','Todas las recetas para suscriptores y el libro completo durante un año.',1),
 ('suscripcion-mensual','month','Suscripción mensual','Todas las recetas para suscriptores y el libro completo, mes a mes.',2),
 ('libro-pdf','item','Libro en PDF','Del descarte al descubrimiento I+D Balcón, para descargar y conservar.',3)
on conflict do nothing;
update public.products set description=replace(description,'I+D balcón','I+D Balcón') where id='libro-pdf' and description like '%I+D balcón%';
-- Identificadores que deben llevar estos productos en App Store Connect. Vacío: no se vende en el iPhone.
update public.products p set apple_product_id=a.apple from (values
 ('suscripcion-anual','com.balcondelzocalo.idbalcon.anual'),('suscripcion-mensual','com.balcondelzocalo.idbalcon.mensual'),('libro-pdf','com.balcondelzocalo.idbalcon.libro')) a(id,apple)
where p.id=a.id and p.apple_product_id='';
create unique index if not exists products_apple on public.products(apple_product_id) where apple_product_id<>'';
-- Desde el 2026-12-26 todo el contenido es gratis: estos productos ya no se venden. Se conservan sus registros y los de quien los tuvo.
update public.products set active=false,updated_at=now() where id in('suscripcion-anual','suscripcion-mensual','libro-pdf') and active;
create table if not exists public.entitlements(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null,          -- 'suscripcion' o el id de un artículo
  source text not null check(source in('stripe','apple','regalo','admin')),
  external_id text not null,         -- suscripción, pago o código que lo originó
  starts_at timestamptz not null default now(),
  expires_at timestamptz,            -- null: para siempre (artículos comprados)
  revoked boolean not null default false,
  renews boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(source,external_id,product_id)
);
create index if not exists entitlements_user on public.entitlements(user_id,product_id);
-- Solo Apple: fecha del último cobro y de la última firma. Con ellas un recibo viejo no pisa a uno nuevo.
alter table public.entitlements add column if not exists purchased_at timestamptz, add column if not exists signed_at timestamptz;
create or replace function public.has_access(p_product text default 'suscripcion') returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.entitlements e where e.user_id=auth.uid() and not e.revoked
    and e.starts_at<=now() and (e.expires_at is null or e.expires_at>now()) and e.product_id in('suscripcion',p_product));
$$;
drop function if exists public.list_products(); -- cambió lo que devuelve
create function public.list_products() returns table(id text,kind text,name text,description text,price_cents integer,currency text,active boolean,apple_product_id text)
language sql stable security definer set search_path='' as $$
  select p.id,p.kind,p.name,p.description,p.price_cents,p.currency,p.active,p.apple_product_id from public.products p where p.active or public.is_site_admin() order by p.position,p.id;
$$;
create or replace function public.admin_save_product(p_id text,p_kind text,p_name text,p_description text,p_price_cents integer,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_admin();
  insert into public.products(id,kind,name,description,price_cents,active,position) values(p_id,p_kind,trim(p_name),trim(coalesce(p_description,'')),p_price_cents,p_active,10)
  on conflict(id) do update set name=excluded.name,description=excluded.description,price_cents=excluded.price_cents,active=excluded.active,updated_at=now();
end $$;

-- Contenido reservado. Hoy no hay ninguno: la app muestra todas las recetas sin preguntar por accesos.
create table if not exists public.premium_content(
  id text primary key check(length(id) between 1 and 120),
  content jsonb not null check(octet_length(content::text)<=200000),
  updated_at timestamptz not null default now()
);
create or replace function public.get_premium(p_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_site_admin() and not public.has_access('receta-'||p_id) then raise exception 'subscription_required' using errcode='42501'; end if;
  return (select content from public.premium_content where id=p_id);
end $$;
create or replace function public.admin_save_premium(p_id text,p_content jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_admin();
  insert into public.premium_content(id,content) values(p_id,p_content) on conflict(id) do update set content=excluded.content,updated_at=now();
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('premium-files','premium-files',false,52428800,array['application/pdf'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists premium_files_read on storage.objects;
create policy premium_files_read on storage.objects for select to authenticated using(bucket_id='premium-files' and (public.is_site_admin() or public.has_access('libro-pdf')));
drop policy if exists premium_files_guard on storage.objects;
create policy premium_files_guard on storage.objects as restrictive for select to anon,authenticated using(bucket_id<>'premium-files' or public.is_site_admin() or public.has_access('libro-pdf'));
drop policy if exists premium_files_write on storage.objects;
create policy premium_files_write on storage.objects for insert to authenticated with check(bucket_id='premium-files' and public.is_site_admin());
drop policy if exists premium_files_update on storage.objects;
create policy premium_files_update on storage.objects for update to authenticated using(bucket_id='premium-files' and public.is_site_admin()) with check(bucket_id='premium-files' and public.is_site_admin());
drop policy if exists work_files_delete_own on storage.objects;
create policy work_files_delete_own on storage.objects for delete to authenticated using(bucket_id='work-files' and (split_part(name,'/',1)=auth.uid()::text or public.is_site_admin()));

-- ───────────── Ofertas con QR de un solo uso ─────────────
create table if not exists public.offers(
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 3 and 80),
  benefit text not null check(benefit in('suscripcion','porcentaje','monto','articulo')),
  amount integer not null default 0,   -- meses de suscripción, porcentaje o centavos
  product_id text not null default '', -- artículo que regala, o producto al que se limita el descuento
  message text not null default '' check(length(message)<=300),
  starts_at timestamptz not null default now(), expires_at timestamptz not null,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(),
  check(expires_at>starts_at),
  check((benefit='suscripcion' and amount between 1 and 24) or (benefit='porcentaje' and amount between 1 and 100) or (benefit='monto' and amount between 100 and 10000000) or (benefit='articulo' and product_id<>''))
);
-- El código en claro solo se muestra al crearlo. Aquí queda su huella y las últimas cuatro letras.
create table if not exists public.offer_codes(
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers(id) on delete cascade,
  code_hash bytea not null unique, hint text not null,
  assigned_to text not null default '',      -- correo opcional: solo esa cuenta puede canjearlo
  status text not null default 'disponible' check(status in('disponible','canjeado','anulado')),
  redeemed_by uuid references auth.users(id) on delete set null,
  identity_hash bytea, redeemed_at timestamptz, used_in_payment timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists offer_codes_offer on public.offer_codes(offer_id,created_at);
-- La misma persona (aunque borre su cuenta o use alias del mismo correo) no repite una oferta.
create unique index if not exists offer_one_per_person on public.offer_codes(offer_id,identity_hash) where identity_hash is not null;
create table if not exists public.offer_attempts(user_id uuid not null references auth.users(id) on delete cascade,attempted_at timestamptz not null default now());
create index if not exists offer_attempts_user on public.offer_attempts(user_id,attempted_at desc);
create table if not exists public.disposable_domains(domain text primary key);
insert into public.disposable_domains values('mailinator.com'),('guerrillamail.com'),('sharklasers.com'),('10minutemail.com'),('temp-mail.org'),('tempmail.com'),('yopmail.com'),('trashmail.com'),('getnada.com'),('maildrop.cc'),('dispostable.com'),('fakeinbox.com'),('throwawaymail.com'),('mintemail.com'),('emailondeck.com'),('moakt.com'),('mohmal.com'),('tempail.com'),('mail.tm'),('1secmail.com') on conflict do nothing;

-- Gmail ignora puntos y todo lo que va después de «+»: varias direcciones, una sola persona.
create or replace function public.email_identity(p_email text) returns bytea
language plpgsql immutable set search_path='' as $$
declare e text := lower(trim(p_email)); u text := split_part(e,'@',1); d text := split_part(e,'@',2);
begin
  u := split_part(u,'+',1);
  if d='googlemail.com' then d:='gmail.com'; end if;
  if d='gmail.com' then u := replace(u,'.',''); end if;
  return sha256(convert_to(u||'@'||d,'UTF8'));
end $$;
create or replace function public.code_fingerprint(p_code text) returns bytea
language sql immutable set search_path='' as $$
  select sha256(convert_to(translate(regexp_replace(upper(coalesce(p_code,'')),'[^A-Z0-9]','','g'),'OIL','011'),'UTF8'));
$$;
-- 20 símbolos aleatorios de 32 posibles: 100 bits. No se puede adivinar ni numerar.
create or replace function public.new_offer_code() returns text
language plpgsql volatile set search_path='' as $$
declare raw bytea := sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')); alphabet text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; result text := '';
begin
  for i in 0..19 loop
    if i>0 and i%5=0 then result := result||'-'; end if;
    result := result||substr(alphabet,(get_byte(raw,i)%32)+1,1);
  end loop;
  return result;
end $$;

create or replace function public.admin_create_offer(p_name text,p_benefit text,p_amount integer,p_product text,p_message text,p_expires timestamptz,p_quantity integer,p_emails text[] default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_admin(); offer uuid; code text; codes jsonb := '[]'; assigned text; new_id uuid;
begin
  if p_quantity is null or p_quantity not between 1 and 500 or p_expires is null or p_expires<=now() or p_expires>now()+interval '3 years' then raise exception 'invalid_offer' using errcode='22023'; end if;
  if p_benefit='articulo' and not exists(select 1 from public.products where id=p_product and kind='item') then raise exception 'invalid_offer' using errcode='22023'; end if;
  if p_benefit in('porcentaje','monto') and coalesce(p_product,'')<>'' and not exists(select 1 from public.products where id=p_product) then raise exception 'invalid_offer' using errcode='22023'; end if;
  insert into public.offers(name,benefit,amount,product_id,message,expires_at,created_by) values(trim(p_name),p_benefit,coalesce(p_amount,0),coalesce(p_product,''),trim(coalesce(p_message,'')),p_expires,me) returning id into offer;
  for i in 1..p_quantity loop
    code := public.new_offer_code(); assigned := lower(trim(coalesce(p_emails[i],'')));
    insert into public.offer_codes(offer_id,code_hash,hint,assigned_to) values(offer,public.code_fingerprint(code),right(code,4),assigned) returning id into new_id;
    codes := codes||jsonb_build_object('id',new_id,'code',code,'assigned_to',assigned);
  end loop;
  return jsonb_build_object('id',offer,'codes',codes);
end $$;
create or replace function public.admin_list_offers() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select o.id,o.name,o.benefit,o.amount,o.product_id,o.message,o.expires_at,o.active,o.created_at,
      count(c.*) filter(where c.status<>'anulado') total,count(c.*) filter(where c.status='canjeado') redeemed
    from public.offers o left join public.offer_codes c on c.offer_id=o.id group by o.id order by o.created_at desc limit 200) x),'[]'::jsonb);
end $$;
create or replace function public.admin_offer_codes(p_offer uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select c.id,c.hint,c.assigned_to,c.status,c.redeemed_at,c.used_in_payment,case when c.redeemed_by is not null then public.member_name(c.redeemed_by) else '' end redeemed_name,
      coalesce((select u.email::text from auth.users u where u.id=c.redeemed_by),'') redeemed_email
    from public.offer_codes c where c.offer_id=p_offer order by c.status='disponible' desc,c.redeemed_at desc nulls last,c.created_at limit 500) x),'[]'::jsonb);
end $$;
create or replace function public.admin_set_offer(p_offer uuid,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$ begin perform public.require_admin(); update public.offers set active=p_active where id=p_offer; end $$;
-- Anular un código ya canjeado también retira lo que regaló.
create or replace function public.admin_revoke_code(p_code uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_admin();
  update public.offer_codes set status='anulado' where id=p_code;
  update public.entitlements set revoked=true,updated_at=now() where source='regalo' and external_id=p_code::text;
end $$;
-- Reemplaza un QR perdido: el anterior deja de servir en el mismo momento.
create or replace function public.admin_reissue_code(p_code uuid) returns text
language plpgsql security definer set search_path='' as $$
declare code text := public.new_offer_code();
begin
  perform public.require_admin();
  update public.offer_codes set code_hash=public.code_fingerprint(code),hint=right(code,4) where id=p_code and status='disponible';
  if not found then raise exception 'code_not_available' using errcode='22023'; end if;
  return code;
end $$;

-- Responde {ok:false,reason} en lugar de lanzar error para que el intento fallido sí quede contado.
create or replace function public.redeem_offer(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_member(); mail text; identity bytea; c public.offer_codes; o public.offers; ends timestamptz; label text;
begin
  select email into mail from auth.users where id=me;
  identity := public.email_identity(mail);
  perform pg_advisory_xact_lock(hashtextextended('canje:'||encode(identity,'hex'),0));
  if (select count(*) from public.offer_attempts where user_id=me and attempted_at>now()-interval '1 hour')>=10 then return jsonb_build_object('ok',false,'reason','too_many_attempts'); end if;
  select * into c from public.offer_codes where code_hash=public.code_fingerprint(p_code) for update;
  if c.id is null then insert into public.offer_attempts(user_id) values(me); return jsonb_build_object('ok',false,'reason','code_unknown'); end if;
  select * into o from public.offers where id=c.offer_id;
  if c.status='canjeado' then
    insert into public.offer_attempts(user_id) values(me);
    return jsonb_build_object('ok',false,'reason',case when c.redeemed_by=me then 'code_already_yours' else 'code_used' end);
  end if;
  if c.status='anulado' or not o.active then return jsonb_build_object('ok',false,'reason','code_revoked'); end if;
  if o.starts_at>now() or o.expires_at<=now() then return jsonb_build_object('ok',false,'reason','code_expired'); end if;
  if c.assigned_to<>'' and public.email_identity(c.assigned_to)<>identity then return jsonb_build_object('ok',false,'reason','code_for_someone_else'); end if;
  if exists(select 1 from public.disposable_domains where domain=split_part(lower(mail),'@',2)) then return jsonb_build_object('ok',false,'reason','temporary_email'); end if;
  if exists(select 1 from public.offer_codes where offer_id=o.id and identity_hash=identity) then return jsonb_build_object('ok',false,'reason','offer_already_used'); end if;
  if o.benefit='suscripcion' and exists(select 1 from public.offer_codes x join public.entitlements e on e.source='regalo' and e.external_id=x.id::text
    where x.identity_hash=identity and e.product_id='suscripcion' and not e.revoked and e.expires_at>now()) then return jsonb_build_object('ok',false,'reason','gift_still_active'); end if;
  update public.offer_codes set status='canjeado',redeemed_by=me,identity_hash=identity,redeemed_at=now() where id=c.id;
  if o.benefit='suscripcion' then
    ends := now()+make_interval(months=>o.amount);
    insert into public.entitlements(user_id,product_id,source,external_id,expires_at) values(me,'suscripcion','regalo',c.id::text,ends);
  elsif o.benefit='articulo' then
    insert into public.entitlements(user_id,product_id,source,external_id) values(me,o.product_id,'regalo',c.id::text);
  end if;
  perform public.notify_safe('user',me,'offer_redeemed','Tu regalo ya está en tu cuenta',o.name,'#cuenta',null,'canje:'||c.id);
  return jsonb_build_object('ok',true,'benefit',o.benefit,'amount',o.amount,'product_id',o.product_id,'name',o.name,'message',o.message,'expires_at',ends);
end $$;

-- ───────────── Cuenta ─────────────
create or replace function public.my_account() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid();
begin
  if me is null then return null; end if;
  return jsonb_build_object('name',public.member_name(me),
    'confirmed',exists(select 1 from auth.users where id=me and email_confirmed_at is not null),
    'suspended',exists(select 1 from public.member_profiles where user_id=me and banned),
    'subscribed',public.has_access('suscripcion'),
    'access',coalesce((select jsonb_agg(jsonb_build_object('product_id',e.product_id,'source',e.source,'expires_at',e.expires_at,'renews',e.renews) order by e.expires_at desc nulls first)
      from public.entitlements e where e.user_id=me and not e.revoked and (e.expires_at is null or e.expires_at>now())),'[]'::jsonb),
    'discounts',coalesce((select jsonb_agg(jsonb_build_object('name',o.name,'benefit',o.benefit,'amount',o.amount,'product_id',o.product_id,'expires_at',o.expires_at))
      from public.offer_codes c join public.offers o on o.id=c.offer_id where c.redeemed_by=me and c.status='canjeado' and c.used_in_payment is null and o.benefit in('porcentaje','monto') and o.expires_at>now()),'[]'::jsonb),
    'favorites',coalesce((select jsonb_agg(target_id) from public.member_marks where user_id=me and target_kind='recipe' and mark='save'),'[]'::jsonb));
end $$;
create or replace function public.set_member_name(p_name text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := public.require_member(); n text := trim(coalesce(p_name,''));
begin
  if length(n) not between 2 and 60 then raise exception 'invalid_post' using errcode='22023'; end if;
  perform public.require_clean(n);
  insert into public.member_profiles(user_id,display_name) values(me,n) on conflict(user_id) do update set display_name=excluded.display_name;
  update public.work_submissions set author_name=n where author_id=me;
end $$;
-- Borra la cuenta y todo lo que publicó. Una suscripción de Stripe que se renueva se cancela antes.
create or replace function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid();
begin
  if me is null or p_confirm is distinct from 'ELIMINAR' then raise exception 'confirmation_required' using errcode='42501'; end if;
  if exists(select 1 from public.cms_admins where user_id=me and owner) then raise exception 'owner_cannot_be_deleted' using errcode='42501'; end if;
  if exists(select 1 from public.entitlements where user_id=me and source='stripe' and renews and not revoked and expires_at>now()) then raise exception 'cancel_subscription_first' using errcode='22023'; end if;
  delete from auth.users where id=me;
end $$;

-- ───────────── Boletín y contacto ─────────────
create table if not exists public.newsletter_subscribers(email text primary key check(length(email)<=254),source text not null default '',created_at timestamptz not null default now());
create table if not exists public.contact_messages(
  id bigint generated always as identity primary key,
  topic text not null check(topic in('publicar','comunidad','cuenta','otro')),
  name text not null check(length(name) between 2 and 80), email text not null check(length(email)<=254),
  message text not null check(length(message) between 10 and 3000), attended boolean not null default false, created_at timestamptz not null default now()
);
create or replace function public.valid_email(p text) returns boolean language sql immutable set search_path='' as $$ select coalesce(p,'') ~ '^[^[:space:]@<>"]+@[^[:space:]@<>"]+\.[a-zA-Z]{2,}$' and length(p)<=254; $$;
create or replace function public.join_newsletter(p_email text,p_source text default '') returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.valid_email(trim(p_email)) then raise exception 'invalid_email' using errcode='22023'; end if;
  if (select count(*) from public.newsletter_subscribers where created_at>now()-interval '1 hour')>=300 then raise exception 'posting_too_fast' using errcode='22023'; end if;
  insert into public.newsletter_subscribers(email,source) values(lower(trim(p_email)),left(coalesce(p_source,''),40)) on conflict do nothing;
end $$;
create or replace function public.send_contact(p_topic text,p_name text,p_email text,p_message text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.valid_email(trim(p_email)) then raise exception 'invalid_email' using errcode='22023'; end if;
  if (select count(*) from public.contact_messages where email=lower(trim(p_email)) and created_at>now()-interval '1 day')>=5
    or (select count(*) from public.contact_messages where created_at>now()-interval '1 hour')>=100 then raise exception 'posting_too_fast' using errcode='22023'; end if;
  insert into public.contact_messages(topic,name,email,message) values(p_topic,trim(p_name),lower(trim(p_email)),trim(p_message));
  perform public.notify_safe('admins',null,'contact_new','Nuevo mensaje de '||left(trim(p_name),60),left(trim(p_message),300),'#admin',null,null);
end $$;

-- ───────────── Panel: moderación, suscriptores y mensajes ─────────────
create or replace function public.admin_moderation() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'reports',coalesce((select jsonb_agg(to_jsonb(x)) from (
      select r.target_kind kind,r.target_id id,count(*) total,array_agg(distinct r.reason) reasons,max(r.created_at) last_at,string_agg(nullif(r.detail,''),' · ') detail,
        public.member_name(public.content_author(r.target_kind,r.target_id)) author_name,
        coalesce((select p.banned from public.member_profiles p where p.user_id=public.content_author(r.target_kind,r.target_id)),false) banned,
        case r.target_kind when 'topic' then (select t.title||E'\n'||t.body from public.forum_topics t where t.id=r.target_id) when 'reply' then (select t.body from public.forum_replies t where t.id=r.target_id)
          when 'review' then (select t.rating||' de 5 estrellas' from public.site_reviews t where t.id=r.target_id) else (select t.title||E'\n'||t.summary from public.work_submissions t where t.id=r.target_id) end content,
        case r.target_kind when 'topic' then (select t.hidden from public.forum_topics t where t.id=r.target_id) when 'reply' then (select t.hidden from public.forum_replies t where t.id=r.target_id)
          when 'review' then (select t.hidden from public.site_reviews t where t.id=r.target_id) else (select t.hidden from public.work_submissions t where t.id=r.target_id) end hidden
      from public.content_reports r where not r.resolved and public.content_author(r.target_kind,r.target_id) is not null group by r.target_kind,r.target_id order by max(r.created_at) desc limit 100) x),'[]'::jsonb),
    'words',coalesce((select jsonb_agg(word order by word) from public.banned_words),'[]'::jsonb),
    'suspended',coalesce((select jsonb_agg(jsonb_build_object('user_id',user_id,'name',public.member_name(user_id))) from public.member_profiles where banned),'[]'::jsonb));
end $$;
create or replace function public.admin_moderate(p_kind text,p_id uuid,p_action text) returns void
language plpgsql security definer set search_path='' as $$
declare author uuid := public.content_author(p_kind,p_id); hide boolean := p_action='hide';
begin
  perform public.require_admin();
  if author is null then raise exception 'content_not_found' using errcode='22023'; end if;
  if p_action in('hide','show') then
    if p_kind='topic' then update public.forum_topics set hidden=hide where id=p_id;
    elsif p_kind='reply' then update public.forum_replies set hidden=hide where id=p_id;
    elsif p_kind='review' then update public.site_reviews set hidden=hide where id=p_id;
    else update public.work_submissions set hidden=hide where id=p_id; end if;
  elsif p_action='delete' then perform public.delete_content(p_kind,p_id);
  elsif p_action in('pin','unpin') then update public.forum_topics set pinned=(p_action='pin') where id=p_id;
  elsif p_action in('lock','unlock') then update public.forum_topics set locked=(p_action='lock') where id=p_id;
  elsif p_action='suspend' then
    if exists(select 1 from public.cms_admins where user_id=author) then raise exception 'admin_cannot_be_suspended' using errcode='42501'; end if;
    insert into public.member_profiles(user_id,banned) values(author,true) on conflict(user_id) do update set banned=true;
  else raise exception 'invalid_post' using errcode='22023'; end if;
  if p_action in('hide','show','delete','suspend') then update public.content_reports set resolved=true where target_kind=p_kind and target_id=p_id; end if;
end $$;
create or replace function public.admin_unsuspend(p_user uuid) returns void
language plpgsql security definer set search_path='' as $$ begin perform public.require_admin(); update public.member_profiles set banned=false where user_id=p_user; end $$;
create or replace function public.admin_set_word(p_word text,p_on boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_admin();
  if p_on then insert into public.banned_words(word) values(lower(trim(p_word))) on conflict do nothing; else delete from public.banned_words where word=lower(trim(p_word)); end if;
end $$;
create or replace function public.admin_members(p_search text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_admin();
  return jsonb_build_object('total',(select count(*) from auth.users),
    'subscribed',(select count(distinct user_id) from public.entitlements where product_id='suscripcion' and not revoked and (expires_at is null or expires_at>now())),
    'items',coalesce((select jsonb_agg(to_jsonb(x)) from (
      select u.id,u.email::text,public.member_name(u.id) name,u.created_at,u.email_confirmed_at is not null confirmed,
        (select jsonb_agg(jsonb_build_object('id',e.id,'product_id',e.product_id,'source',e.source,'expires_at',e.expires_at,'renews',e.renews)) from public.entitlements e where e.user_id=u.id and not e.revoked and (e.expires_at is null or e.expires_at>now())) access
      from auth.users u where coalesce(p_search,'')='' or u.email ilike '%'||p_search||'%' or public.member_name(u.id) ilike '%'||p_search||'%'
      order by u.created_at desc limit 100) x),'[]'::jsonb));
end $$;
-- Suscripciones activas, una por persona. Lo que se paga manda sobre lo regalado para que las partes sumen el total.
create or replace function public.admin_subscriptions() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_admin();
  return (with active as (
    select distinct on(e.user_id) e.user_id,e.source,e.starts_at,e.expires_at,e.renews from public.entitlements e
    where e.product_id='suscripcion' and not e.revoked and e.starts_at<=now() and (e.expires_at is null or e.expires_at>now())
    order by e.user_id,e.source in('stripe','apple') desc,e.renews desc,e.expires_at desc nulls first)
  select jsonb_build_object('total',count(*),'stripe',count(*) filter(where source='stripe'),'apple',count(*) filter(where source='apple'),
    'regalo',count(*) filter(where source='regalo'),'admin',count(*) filter(where source='admin'),
    'ending',count(*) filter(where source in('stripe','apple') and not renews),
    'items',coalesce((select jsonb_agg(to_jsonb(x)) from (
      select public.member_name(a.user_id) name,u.email::text,a.source,a.expires_at,a.renews from active a join auth.users u on u.id=a.user_id
      order by a.starts_at desc,a.user_id limit 200) x),'[]'::jsonb)) from active);
end $$;
create or replace function public.admin_grant_access(p_user uuid,p_months integer) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_admin();
  if p_months is null or p_months not between 1 and 24 then raise exception 'invalid_offer' using errcode='22023'; end if;
  insert into public.entitlements(user_id,product_id,source,external_id,expires_at) values(p_user,'suscripcion','admin',gen_random_uuid()::text,now()+make_interval(months=>p_months));
end $$;
create or replace function public.admin_revoke_access(p_entitlement uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_admin();
  update public.entitlements set revoked=true,updated_at=now() where id=p_entitlement and source in('regalo','admin');
  if not found then raise exception 'manage_in_store' using errcode='22023'; end if;
end $$;
create or replace function public.admin_inbox() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_admin();
  return jsonb_build_object('messages',coalesce((select jsonb_agg(to_jsonb(m)) from (select * from public.contact_messages order by attended,created_at desc limit 200) m),'[]'::jsonb),
    'newsletter',coalesce((select jsonb_agg(jsonb_build_object('email',email,'created_at',created_at)) from (select * from public.newsletter_subscribers order by created_at desc limit 5000) n),'[]'::jsonb));
end $$;
create or replace function public.admin_attend_message(p_id bigint,p_attended boolean) returns void
language plpgsql security definer set search_path='' as $$ begin perform public.require_admin(); update public.contact_messages set attended=p_attended where id=p_id; end $$;

-- ───────────── Stripe: solo lo llama el servidor (service_role) ─────────────
create table if not exists public.stripe_customers(user_id uuid primary key references auth.users(id) on delete cascade,customer_id text not null unique);
create table if not exists public.stripe_events(id text primary key,type text not null,received_at timestamptz not null default now());
create or replace function public.stripe_checkout_context(p_user uuid,p_product text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p public.products; d record;
begin
  select * into p from public.products where id=p_product and active;
  if p.id is null then return jsonb_build_object('error','product_not_found'); end if;
  if p.price_cents is null then return jsonb_build_object('error','price_missing'); end if;
  if exists(select 1 from public.entitlements e where e.user_id=p_user and not e.revoked and (e.expires_at is null or e.expires_at>now())
    and (e.product_id=p.id or (p.kind<>'item' and e.product_id='suscripcion' and e.source in('stripe','apple')))) then return jsonb_build_object('error','already_owned'); end if;
  select c.id,o.benefit,o.amount into d from public.offer_codes c join public.offers o on o.id=c.offer_id
    where c.redeemed_by=p_user and c.status='canjeado' and c.used_in_payment is null and o.benefit in('porcentaje','monto') and o.active and o.expires_at>now() and o.product_id in('',p.id)
    order by case o.benefit when 'porcentaje' then p.price_cents*o.amount/100 else o.amount end desc limit 1;
  return jsonb_build_object('id',p.id,'kind',p.kind,'name',p.name,'price_cents',p.price_cents,'currency',p.currency,
    'customer_id',(select customer_id from public.stripe_customers where user_id=p_user),
    'discount',case when d.id is null then null else jsonb_build_object('code_id',d.id,'benefit',d.benefit,'amount',d.amount) end);
end $$;
create or replace function public.stripe_link_customer(p_user uuid,p_customer text) returns void
language sql security definer set search_path='' as $$ insert into public.stripe_customers values(p_user,p_customer) on conflict(user_id) do update set customer_id=excluded.customer_id; $$;
create or replace function public.stripe_customer_of(p_user uuid) returns text
language sql stable security definer set search_path='' as $$ select customer_id from public.stripe_customers where user_id=p_user; $$;
-- Idempotente: repetir el mismo aviso de Stripe deja el mismo resultado.
create or replace function public.stripe_apply(p_event text,p_type text,p_user uuid,p_product text,p_external text,p_expires timestamptz,p_revoked boolean,p_renews boolean,p_discount uuid default null) returns void
language plpgsql security definer set search_path='' as $$
begin
  insert into public.stripe_events(id,type) values(p_event,p_type) on conflict do nothing;
  if p_user is not null and exists(select 1 from auth.users where id=p_user) and p_external is not null then
    insert into public.entitlements(user_id,product_id,source,external_id,expires_at,revoked,renews) values(p_user,p_product,'stripe',p_external,p_expires,p_revoked,p_renews)
    on conflict(source,external_id,product_id) do update set expires_at=excluded.expires_at,revoked=excluded.revoked,renews=excluded.renews,updated_at=now();
  end if;
  if p_discount is not null then update public.offer_codes set used_in_payment=coalesce(used_in_payment,now()) where id=p_discount; end if;
end $$;
create or replace function public.stripe_revoke(p_event text,p_type text,p_external text) returns void
language plpgsql security definer set search_path='' as $$
begin
  insert into public.stripe_events(id,type) values(p_event,p_type) on conflict do nothing;
  update public.entitlements set revoked=true,renews=false,updated_at=now() where source='stripe' and external_id=p_external;
end $$;

-- ───────────── Apple: solo lo llama el servidor (service_role), con recibos cuya firma ya se comprobó ─────────────
-- p_claimant: cuenta con la sesión abierta en el iPhone (null en los avisos de Apple). p_buyer: cuenta que la app anotó al comprar.
-- Una compra pertenece a una sola cuenta: la que la hizo o, si se canjeó un código fuera de la app, la primera que la presenta.
-- Si la suscripción venció y la misma persona vuelve a pagar con otra cuenta de la app, pasa a esa cuenta.
-- Repetir el mismo recibo, o recibirlos en desorden, deja el mismo resultado.
create or replace function public.apple_apply(p_claimant uuid,p_buyer uuid,p_apple_product text,p_external text,p_expires timestamptz,p_revoked boolean,p_renews boolean,p_purchased timestamptz,p_signed timestamptz) returns text
language plpgsql security definer set search_path='' as $$
declare sold public.products; product text; holder uuid;
begin
  select * into sold from public.products where apple_product_id=p_apple_product and p_apple_product<>'';
  if sold.id is null then return 'unknown_product'; end if;
  product := case sold.kind when 'item' then sold.id else 'suscripcion' end;
  perform pg_advisory_xact_lock(hashtextextended('apple:'||p_external,0));
  select user_id into holder from public.entitlements where source='apple' and external_id=p_external and product_id=product;
  holder := coalesce((select id from auth.users where id=p_buyer),holder,p_claimant);
  if holder is null then return 'unclaimed'; end if;
  insert into public.entitlements as e(user_id,product_id,source,external_id,expires_at,revoked,renews,purchased_at,signed_at)
  values(holder,product,'apple',p_external,p_expires,p_revoked,not p_revoked and p_expires is not null and coalesce(p_renews,true),p_purchased,p_signed)
  on conflict(source,external_id,product_id) do update set
    user_id=excluded.user_id,
    -- Sin datos de renovación (recibo del teléfono) se conserva lo que Apple ya había avisado de este mismo periodo.
    expires_at=case when p_renews is null and e.purchased_at=excluded.purchased_at then greatest(e.expires_at,excluded.expires_at) else excluded.expires_at end,
    renews=case when p_renews is null and not p_revoked and e.purchased_at=excluded.purchased_at then e.renews else excluded.renews end,
    revoked=excluded.revoked,purchased_at=excluded.purchased_at,signed_at=excluded.signed_at,updated_at=now()
  where (excluded.purchased_at,excluded.signed_at)>=(e.purchased_at,e.signed_at);
  select user_id into holder from public.entitlements where source='apple' and external_id=p_external and product_id=product;
  return case when p_claimant is null or p_claimant=holder then 'ok' else 'other_account' end;
end $$;

-- ───────────── Cierre de permisos ─────────────
do $$
declare t text; f record;
  open_to_all text[] := array['forum_list','forum_thread','reviews_overview','public_works','community_works','is_public_work_file','list_products','join_newsletter','send_contact','has_access'];
  signed_in text[] := array['forum_post_topic','forum_post_reply','delete_content','report_content','block_author','my_blocks','unblock_author','save_review','set_mark','get_premium','redeem_offer','my_account','set_member_name','delete_my_account','work_quota','can_add_work_file',
    'admin_save_product','admin_save_premium','admin_create_offer','admin_list_offers','admin_offer_codes','admin_set_offer','admin_revoke_code','admin_reissue_code','admin_moderation','admin_moderate','admin_unsuspend','admin_set_word','admin_members','admin_subscriptions','admin_grant_access','admin_revoke_access','admin_inbox','admin_attend_message','admin_review_work'];
  internal text[] := array['member_name','require_member','require_admin','notify_safe','plain_text','forbidden_word','require_clean','content_author','i_blocked','email_identity','code_fingerprint','new_offer_code','valid_email','work_limit','guard_work'];
  server_only text[] := array['stripe_checkout_context','stripe_link_customer','stripe_customer_of','stripe_apply','stripe_revoke','apple_apply'];
begin
  foreach t in array array['member_profiles','member_marks','banned_words','forum_topics','forum_replies','site_reviews','content_reports','member_blocks','products','entitlements','premium_content','offers','offer_codes','offer_attempts','disposable_domains','newsletter_subscribers','contact_messages','stripe_customers','stripe_events','work_submission_log'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated',t);
  end loop;
  for f in select p.oid::regprocedure sig,p.proname::text fn from pg_proc p where p.pronamespace='public'::regnamespace and p.proname::text=any(open_to_all||signed_in||internal||server_only) loop
    execute format('revoke all on function %s from public,anon,authenticated',f.sig);
    if f.fn=any(open_to_all) then execute format('grant execute on function %s to anon,authenticated',f.sig);
    elsif f.fn=any(signed_in) then execute format('grant execute on function %s to authenticated',f.sig);
    elsif f.fn=any(server_only) then execute format('grant execute on function %s to service_role',f.sig); end if;
  end loop;
end $$;
notify pgrst,'reload schema';
