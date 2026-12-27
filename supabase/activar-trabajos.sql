-- Activa la aprobación y los límites de «Comparte tu trabajo». Copia todo, pégalo en Supabase y pulsa Run. Se puede repetir.
begin;
set local lock_timeout='8s';
create or replace function public.submit_work(work_title text, work_kind text, work_summary text,
  work_body text, work_reference text default '', work_attachments text[] default '{}')
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid; account_id uuid := auth.uid(); item text;
begin
  if account_id is null or not exists(select 1 from auth.users where id=account_id and email_confirmed_at is not null) then
    raise exception 'confirmed_account_required' using errcode='42501';
  end if;
  if work_title is null or length(trim(work_title)) not between 3 and 160
    or work_kind is null or work_kind not in ('research','development')
    or work_summary is null or length(trim(work_summary)) not between 20 and 1500
    or work_body is null or length(trim(work_body)) not between 50 and 20000
    or work_reference is null or length(work_reference)>2000
    or (work_reference<>'' and work_reference !~ '^https://[^[:space:]<>]+$')
    or work_attachments is null or cardinality(work_attachments)>3 then
    raise exception 'invalid_submission' using errcode='22023';
  end if;
  foreach item in array work_attachments loop
    if item is null or item !~ ('^' || account_id::text || '/[a-z0-9-]+\.(pdf|docx|jpg|png|webp)$')
      or not exists(select 1 from storage.objects where bucket_id='work-files' and name=item) then
      raise exception 'invalid_attachment' using errcode='22023';
    end if;
  end loop;
  -- Los límites de envío y la aprobación los exige el disparador guard_work, en plataforma.sql.
  insert into public.work_submissions(author_id,title,kind,summary,body,reference_url,attachment_paths)
  values(account_id,trim(work_title),work_kind,trim(work_summary),trim(work_body),work_reference,work_attachments)
  returning id into new_id;
  return new_id;
end $$;
create or replace function public.submit_work_with_visibility(work_title text,work_kind text,work_summary text,
 work_body text,work_reference text default '',work_attachments text[] default '{}',work_visibility text default 'private')
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid; display_name text;
begin
 if work_visibility is null or work_visibility not in ('private','public') then raise exception 'invalid_visibility' using errcode='22023'; end if;
 result_id := public.submit_work(work_title,work_kind,work_summary,work_body,work_reference,work_attachments);
 display_name := public.member_name(auth.uid());
 update public.work_submissions set visibility=work_visibility,author_name=display_name where id=result_id;
 return result_id;
end $$;
create or replace function public.tg_notify_work_insert() returns trigger language plpgsql security definer set search_path='' as $$
declare who text; k text := case new.kind when 'research' then 'investigación' else 'desarrollo' end;
begin
 select left(coalesce(nullif(trim(raw_user_meta_data->>'full_name'),''),'Participante'),100) into who from auth.users where id=new.author_id;
 perform public.notify_internal('user',new.author_id,'work_received','Gracias por compartir «'||left(new.title,150)||'»',
  'Recibimos tu '||k||'. Si pediste publicarlo, aparecerá en Comunidad cuando el equipo lo apruebe. Si tu proyecto es seleccionado, te contactaremos de forma privada para asegurar tu participación.','#comparte',
  jsonb_build_object('work_id',new.id,'title',left(new.title,160),'kind',new.kind,'name',who),null,'work:'||new.id);
 perform public.notify_internal('admins',null,'work_new','Nueva propuesta: «'||left(new.title,150)||'»',who||' envió '||case new.kind when 'research' then 'una ' else 'un ' end||k||'. Revísala en Trabajos recibidos; no se publica hasta que la apruebes.','#admin',
  jsonb_build_object('work_id',new.id),new.author_id,'work-admin:'||new.id);
 return new;
exception when others then return new;
end $$;
create or replace function public.tg_notify_work_update() returns trigger language plpgsql security definer set search_path='' as $$
declare label text; stamp text;
begin
 if new.status is distinct from old.status or new.feedback is distinct from old.feedback then
  label := case new.status when 'reviewing' then 'En revisión' when 'selected' then 'Seleccionada para explorar colaboración' when 'declined' then 'No seleccionada' else 'Recibida' end;
  stamp := floor(extract(epoch from coalesce(new.reviewed_at,now())))::bigint::text;
  perform public.notify_internal('user',new.author_id,'work_review','Checo respondió a «'||left(new.title,140)||'»',
   'Estado: '||label||case when new.feedback<>'' then E'\n\n'||left(new.feedback,1500) else '' end,'#comparte',
   jsonb_build_object('work_id',new.id,'status',new.status),new.reviewed_by,'review:'||new.id||':'||stamp);
  perform public.notify_internal('admins',null,'work_status','Propuesta actualizada: «'||left(new.title,140)||'»','Nuevo estado: '||label||'.','#admin',
   jsonb_build_object('work_id',new.id),new.reviewed_by,'review-admin:'||new.id||':'||stamp);
 end if;
 if to_jsonb(new)->>'visibility'='public' and to_jsonb(old)->>'visibility' is distinct from 'public' and to_jsonb(new)->>'approval'='pending' and old.created_at<now() then
  perform public.notify_internal('admins',null,'work_public','Piden publicar una propuesta: «'||left(new.title,140)||'»','Era privada. Apruébala o recházala en Trabajos recibidos.','#admin',
   jsonb_build_object('work_id',new.id),new.author_id,null);
 end if;
 return new;
exception when others then return new;
end $$;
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
drop policy if exists work_files_delete_own on storage.objects;
create policy work_files_delete_own on storage.objects for delete to authenticated using(bucket_id='work-files' and (split_part(name,'/',1)=auth.uid()::text or public.is_site_admin()));
alter table public.work_submission_log enable row level security;
revoke all on public.work_submission_log from anon,authenticated;
revoke all on function public.work_limit(uuid,boolean,boolean),public.guard_work(),public.work_quota(boolean),public.can_add_work_file(text),public.admin_review_work(uuid,text,text) from public,anon,authenticated;
grant execute on function public.work_quota(boolean),public.can_add_work_file(text),public.admin_review_work(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
