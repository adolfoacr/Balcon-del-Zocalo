-- Comprueba permisos, foro, reseñas, accesos y canje único. Falla con un error en la primera regla que no se cumpla.
\set ON_ERROR_STOP on
create schema t;
create function t.ok(cond boolean,label text) returns void language plpgsql as $$ begin if cond is not true then raise exception 'FALLA: %',label; end if; raise notice 'ok: %',label; end $$;
create function t.fails(q text,expected text,label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm like '%'||expected||'%' then raise notice 'ok: %',label; return; end if;
    raise exception 'FALLA: % (se esperaba %, llegó %)',label,expected,sqlerrm;
  end;
  raise exception 'FALLA: % (no hubo error)',label;
end $$;
grant usage on schema t to public; grant execute on all functions in schema t to public;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','dueno@ejemplo.com',now(),'{"full_name":"Dueño"}'),
 ('00000000-0000-0000-0000-000000000001','ana.lopez@gmail.com',now(),'{"full_name":"Ana"}'),
 ('00000000-0000-0000-0000-000000000002','beto@ejemplo.com',now(),'{"full_name":"Beto"}'),
 ('00000000-0000-0000-0000-000000000003','analopez+2@gmail.com',now(),'{"full_name":"Ana dos"}'),
 ('00000000-0000-0000-0000-000000000004','sin@ejemplo.com',null,'{"full_name":"Sin confirmar"}'),
 ('00000000-0000-0000-0000-000000000005','x@mailinator.com',now(),'{}'),
 ('00000000-0000-0000-0000-000000000006','cata@ejemplo.com',now(),'{"full_name":"Cata"}');
select public.bootstrap_site_owner('dueno@ejemplo.com');
create table t.v(k text primary key,j jsonb); grant all on t.v to public;

set role anon; select set_config('test.uid','',false);
select t.fails($$select public.forum_post_topic('Hola a todos','Mensaje de prueba')$$,'permission denied','visitante no puede escribir en el foro');
select t.fails($$select public.save_review(5,'')$$,'permission denied','visitante no puede reseñar');
select t.fails($$select * from public.offer_codes$$,'permission denied','visitante no lee códigos');
select t.fails($$select * from public.entitlements$$,'permission denied','visitante no lee accesos');
select t.fails($$select public.admin_subscriptions()$$,'permission denied','visitante no ve cuántas suscripciones hay');
select t.fails($$select public.member_name('00000000-0000-0000-0000-000000000001')$$,'permission denied','función interna cerrada');
select t.fails($$select public.stripe_apply('e','x',null,'p','x',now(),false,false)$$,'permission denied','visitante no escribe pagos');
select t.ok((select count(*)=0 from public.forum_list()),'visitante sí puede leer el foro');
select public.join_newsletter('Lector@Ejemplo.com','inicio'); select public.join_newsletter('lector@ejemplo.com','inicio');
select t.fails($$select public.join_newsletter('nada')$$,'invalid_email','boletín pide correo válido');
select public.send_contact('publicar','Lectora','l@ejemplo.com','Quiero publicar mi investigación.');

set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-000000000004',false);
select t.fails($$select public.forum_post_topic('Hola a todos','Mensaje de prueba')$$,'confirmed_account_required','sin correo confirmado no escribe');
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select t.fails($$select public.stripe_apply('e','x',auth.uid(),'suscripcion','x',null,false,false)$$,'permission denied','una cuenta no puede darse acceso');
select t.fails($$insert into public.entitlements(user_id,product_id,source,external_id) values(auth.uid(),'suscripcion','admin','x')$$,'permission denied','una cuenta no puede insertar acceso');
select t.fails($$select public.admin_create_offer('Regalo','suscripcion',12,'','',now()+interval '1 day',1)$$,'admin_required','solo administradores crean QR');
select t.fails($$select public.admin_members()$$,'admin_required','solo administradores ven cuentas');
select t.fails($$select public.admin_subscriptions()$$,'admin_required','solo administradores ven cuántas suscripciones hay');
insert into t.v values('tema',to_jsonb(public.forum_post_topic('¿Cómo secan la cáscara?','Busco tiempos para mango y piña.','tecnicas')));
select t.fails(format('select public.forum_post_topic(%L,%L)',title,body),'forbidden_language','filtro: '||title) from (values
  ('Eres un pendejo','Mensaje normal'),('Mensaje normal','qué  P U T A  cosa'),('Mensaje normal','eres un p3nd3j0'),('Mensaje normal','puuuutos todos'),('Mensaje normal','C.A.B.R.O.N'),('Mensaje normal','¡Cabrón!'),('Mensaje normal','hijo   de puta'),('Mensaje normal','qué c0ño')) v(title,body);
select t.ok(public.forum_post_topic(title,body) is not null,'permite: '||body) from (values ('Cocina sana','Huevos con chile y panocha, el pinche de cocina y rape.'),('Disputa','La disputa y la reputación del culantro, 100 g de cálculo.'),('Años de trabajo','Hace 5 años cocino con cono y piña.')) v(title,body);
select t.fails($$select public.save_review(6,'')$$,'invalid_post','reseña máximo 5');
select public.save_review(5); select public.save_review(4,'texto que no se guarda');
select t.ok((public.reviews_overview()->>'count')='1' and (public.reviews_overview()->>'average')='4.0','una reseña por persona, editable');
select t.ok(position('texto que no se guarda' in public.reviews_overview()::text)=0,'las reseñas son solo estrellas');
select t.fails(format('select public.report_content(%L,%L,%L)','topic',j#>>'{}','spam'),'content_not_found','no se reporta lo propio') from t.v where k='tema';

select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
select public.forum_post_reply((j#>>'{}')::uuid,'A 55 grados por 10 horas.') from t.v where k='tema';
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select t.ok((select count(*)=1 from public.my_notifications() n join t.v on v.k='tema' where n.kind='forum_reply' and n.data->>'topic'=v.j#>>'{}'),'el aviso de una respuesta lleva a su tema');
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
select t.fails(format('select public.delete_content(%L,%L)','topic',j#>>'{}'),'content_not_found','no se borra lo ajeno') from t.v where k='tema';
select public.report_content('topic',(j#>>'{}')::uuid,'spam') from t.v where k='tema'; select public.report_content('topic',(j#>>'{}')::uuid,'spam') from t.v where k='tema';
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false); select public.report_content('topic',(j#>>'{}')::uuid,'acoso') from t.v where k='tema';
select t.ok((select count(*)=4 from public.forum_list()),'dos reportes no ocultan');
select set_config('test.uid','00000000-0000-0000-0000-000000000006',false); select public.report_content('topic',(j#>>'{}')::uuid,'acoso') from t.v where k='tema';
select t.ok((select count(*)=3 from public.forum_list()),'tres reportes de personas distintas ocultan');
select public.block_author('review',(public.reviews_overview()#>>'{items,0,id}')::uuid);
select t.ok((select count(*)=0 from public.forum_list()) and jsonb_array_length(public.reviews_overview()->'items')=0,'bloquear oculta todo lo de esa persona');
select public.unblock_author(id) from public.my_blocks(); select t.ok((select count(*)=3 from public.forum_list()),'desbloquear lo devuelve');

select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select t.ok(jsonb_array_length(public.admin_moderation()->'reports')=1,'el reporte llega a moderación');
select public.admin_moderate('topic',(j#>>'{}')::uuid,'show') from t.v where k='tema'; select public.admin_moderate('topic',(j#>>'{}')::uuid,'lock') from t.v where k='tema';
select t.ok(jsonb_array_length(public.admin_moderation()->'reports')=0,'mostrar resuelve el reporte');
select t.ok((select count(*)=3 and bool_and(not active) from public.list_products()),'la suscripción y el libro ya no están a la venta');
-- Las reglas de cobro se siguen probando con productos a la venta.
select public.admin_save_product('suscripcion-mensual','month','Suscripción mensual','',null,true); select public.admin_save_product('libro-pdf','item','Libro en PDF','',null,true);
select public.admin_save_product('suscripcion-anual','year','Suscripción anual','',99900,true);
select public.admin_save_premium('receta-x','{"steps":["secreto"]}');
insert into t.v values('regalo',public.admin_create_offer('Regalo anual','suscripcion',12,'','Bienvenida',now()+interval '30 days',3)),
 ('ligado',public.admin_create_offer('Para Beto','suscripcion',12,'','',now()+interval '30 days',1,array['BETO@ejemplo.com'])),
 ('desc',public.admin_create_offer('20 por ciento','porcentaje',20,'suscripcion-anual','',now()+interval '30 days',1)),
 ('libro',public.admin_create_offer('Libro gratis','articulo',0,'libro-pdf','',now()+interval '30 days',1));
select t.fails($$select public.admin_create_offer('Malo','porcentaje',120,'','',now()+interval '1 day',1)$$,'offers_check','porcentaje máximo 100');
reset role;
select t.ok((select count(*)=0 from public.offer_codes c,t.v,jsonb_array_elements(case when jsonb_typeof(v.j)='object' then v.j->'codes' else '[]' end) x where encode(c.code_hash,'escape')=x->>'code' or c.hint=x->>'code'),'la base no guarda el código en claro');
set role authenticated;

select set_config('test.uid','00000000-0000-0000-0000-000000000006',false);
select t.fails($$select public.get_premium('receta-x')$$,'subscription_required','sin acceso no se lee la receta de pago');
select t.ok(public.redeem_offer(j#>>'{codes,0,code}')->>'reason'='code_for_someone_else','QR ligado a otro correo') from t.v where k='ligado';
select t.ok(public.redeem_offer('AAAAA-AAAAA-AAAAA-AAAAA')->>'reason'='code_unknown','código inventado');
select t.ok((public.redeem_offer(lower(replace(j#>>'{codes,0,code}','-',' ')))->>'ok')::boolean,'canje válido aunque se escriba distinto') from t.v where k='regalo';
select t.ok(public.has_access() and public.get_premium('receta-x')->'steps'->>0='secreto','el regalo da acceso');
select t.ok(public.redeem_offer(j#>>'{codes,0,code}')->>'reason'='code_already_yours','no se repite el mismo QR') from t.v where k='regalo';
select t.ok(public.redeem_offer(j#>>'{codes,1,code}')->>'reason'='offer_already_used','otro QR de la misma oferta tampoco') from t.v where k='regalo';
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select t.ok(public.redeem_offer(j#>>'{codes,0,code}')->>'reason'='code_used','QR usado no sirve a otra cuenta') from t.v where k='regalo';
select t.ok((public.redeem_offer(j#>>'{codes,1,code}')->>'ok')::boolean,'segundo QR a segunda persona') from t.v where k='regalo';
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
select t.ok(public.redeem_offer(j#>>'{codes,2,code}')->>'reason'='offer_already_used','alias del mismo Gmail no obtiene otro regalo') from t.v where k='regalo';
select set_config('test.uid','00000000-0000-0000-0000-000000000005',false);
select t.ok(public.redeem_offer(j#>>'{codes,2,code}')->>'reason'='temporary_email','correo desechable rechazado') from t.v where k='regalo';
select count(public.redeem_offer('ZZZZZ'||n)) from generate_series(1,10) n;
select t.ok(public.redeem_offer('ZZZZZ')->>'reason'='too_many_attempts','diez fallos por hora como máximo');
select set_config('test.uid','00000000-0000-0000-0000-000000000006',false);
select t.fails($$select public.delete_my_account('si')$$,'confirmation_required','borrar cuenta pide confirmación');
select t.ok((public.redeem_offer(j#>>'{codes,0,code}')->>'ok')::boolean,'cupón de descuento') from t.v where k='desc';
select t.ok((public.redeem_offer(j#>>'{codes,0,code}')->>'ok')::boolean,'artículo gratis') from t.v where k='libro';
reset role; set role service_role; select set_config('test.uid','',false);
select t.ok(public.stripe_checkout_context('00000000-0000-0000-0000-000000000006','suscripcion-anual')#>>'{discount,amount}'='20','el descuento llega al pago');
select t.ok(public.stripe_checkout_context('00000000-0000-0000-0000-000000000006','suscripcion-mensual')->>'error'='price_missing','sin precio no se vende');
select t.ok(public.stripe_checkout_context('00000000-0000-0000-0000-000000000006','libro-pdf')->>'error' in('price_missing','already_owned'),'artículo ya obtenido o sin precio');
select public.stripe_apply('evt_1','checkout.session.completed','00000000-0000-0000-0000-000000000006','suscripcion','sub_1',now()+interval '1 year',false,true,(public.stripe_checkout_context('00000000-0000-0000-0000-000000000006','suscripcion-anual')#>>'{discount,code_id}')::uuid);
select public.stripe_apply('evt_1','checkout.session.completed','00000000-0000-0000-0000-000000000006','suscripcion','sub_1',now()+interval '1 year',false,true);
select t.ok(public.stripe_checkout_context('00000000-0000-0000-0000-000000000006','suscripcion-anual')->>'error'='already_owned','no se cobra dos veces');
reset role; select t.ok((select count(*)=1 from public.entitlements where source='stripe'),'un aviso repetido no duplica el acceso');
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-000000000006',false);
select t.ok(jsonb_array_length(public.my_account()->'discounts')=0,'el descuento se gasta al pagar');
select t.fails($$select public.delete_my_account('ELIMINAR')$$,'cancel_subscription_first','no deja cobros vivos al borrar la cuenta');
reset role; select public.stripe_revoke('evt_2','customer.subscription.deleted','sub_1'); set role authenticated;
select public.delete_my_account('ELIMINAR');
reset role;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-0000-0000-000000000007','cata@ejemplo.com',now());
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-000000000007',false);
select t.ok(public.redeem_offer(j#>>'{codes,2,code}')->>'reason'='offer_already_used','borrar la cuenta y volver no da otro regalo') from t.v where k='regalo';
select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
insert into t.v select 'nuevo',to_jsonb(public.admin_reissue_code((j#>>'{codes,2,id}')::uuid)) from t.v where k='regalo';
select public.admin_moderate('reply',(public.forum_thread((select (j#>>'{}')::uuid from t.v where k='tema'))#>>'{replies,0,id}')::uuid,'suspend');
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
select t.fails($$select public.save_review(1,'')$$,'account_suspended','cuenta suspendida no escribe');
select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false); select public.admin_unsuspend('00000000-0000-0000-0000-000000000002');
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
select t.ok(public.redeem_offer(j#>>'{codes,2,code}')->>'reason'='code_unknown','QR reemplazado deja de servir') from t.v where k='regalo';
select t.ok((public.redeem_offer(j#>>'{codes,0,code}')->>'ok')::boolean,'QR ligado al correo correcto') from t.v where k='ligado';
select t.ok(public.redeem_offer(j#>>'{}')->>'reason'='gift_still_active','un regalo de suscripción a la vez') from t.v where k='nuevo';
-- Trabajos: nadie ve uno público hasta que un administrador lo aprueba, y nadie puede saltarse los límites.
reset role;
create function t.trabajo(titulo text,cuerpo text,visible text default 'public',archivos text[] default '{}') returns uuid language sql as $$ select public.submit_work_with_visibility(titulo,'development',repeat('Motivación ',4),cuerpo||repeat(' Preparación paso a paso.',4),'',archivos,visible) $$;
set role authenticated;
insert into storage.objects(bucket_id,name) values('work-files','00000000-0000-0000-0000-000000000002/foto.jpg');
insert into t.v values('trabajo',to_jsonb(t.trabajo('Fermento de cáscara','Uno.','public',array['00000000-0000-0000-0000-000000000002/foto.jpg'])));
select t.ok((select count(*)=0 from public.community_works()) and (select count(*)=0 from public.public_works()),'un trabajo nuevo no se ve en Comunidad, ni para su autor');
select t.fails(format('select public.admin_review_work(%L,%L)',j#>>'{}','approved'),'admin_required','nadie aprueba su propio trabajo') from t.v where k='trabajo';
select t.fails($$update public.work_submissions set approval='approved'$$,'permission denied','la aprobación no se escribe directo en la tabla');
select t.fails($$insert into public.work_submissions(author_id,title,kind,summary,body,visibility,approval) values(auth.uid(),'x','research','x','x','public','approved')$$,'permission denied','no se inserta directo en la tabla');
select t.fails($$select * from public.work_submission_log$$,'permission denied','la cuenta de envíos es interna');
select t.fails($$select public.work_limit(auth.uid(),true,true)$$,'permission denied','los límites ajenos no se consultan');
set role anon; select set_config('test.uid','',false);
select t.ok((select count(*)=0 from public.community_works()) and not public.is_public_work_file('00000000-0000-0000-0000-000000000002/foto.jpg') and (select count(*)=0 from storage.objects where bucket_id='work-files'),'un visitante no ve el trabajo sin aprobar ni su foto');
select t.fails($$select public.admin_review_work(gen_random_uuid(),'approved')$$,'permission denied','un visitante no aprueba');
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select t.ok((select count(*)=0 from public.work_submissions) and (select count(*)=0 from storage.objects where bucket_id='work-files'),'otra cuenta tampoco lee el trabajo ni su foto');
select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select t.fails(format('select public.admin_review_work(%L,%L)',j#>>'{}','quizá'),'invalid_review','solo se aprueba o se rechaza') from t.v where k='trabajo';
select public.admin_review_work((j#>>'{}')::uuid,'approved') from t.v where k='trabajo';
set role anon; select set_config('test.uid','',false);
select t.ok((select count(*)=1 from public.community_works()) and (select count(*)=1 from storage.objects where bucket_id='work-files'),'aprobado, cualquiera ve el trabajo y su foto');
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select public.admin_review_work((j#>>'{}')::uuid,'rejected','La foto no es tuya.') from t.v where k='trabajo';
select t.ok((select count(*)=0 from public.community_works()),'rechazar uno publicado lo retira');
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
select t.ok((select approval='rejected' and approval_note='La foto no es tuya.' from public.work_submissions) and exists(select 1 from public.my_notifications() where kind='work_approval' and body='La foto no es tuya.'),'el autor recibe el motivo');
select public.set_work_visibility((j#>>'{}')::uuid,'private') from t.v where k='trabajo'; select public.set_work_visibility((j#>>'{}')::uuid,'public') from t.v where k='trabajo';
select t.ok((select count(*)=0 from public.community_works()),'cambiar la visibilidad no revive un trabajo rechazado');
select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false); select public.admin_review_work((j#>>'{}')::uuid,'approved') from t.v where k='trabajo';
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
delete from storage.objects where name like '%/foto.jpg';
select t.fails($$insert into storage.objects(bucket_id,name) values('work-files','00000000-0000-0000-0000-000000000002/foto.jpg')$$,'row-level security','no se cambia la foto después de la aprobación');
select t.fails($$insert into storage.objects(bucket_id,name) values('work-files','00000000-0000-0000-0000-000000000001/foto.jpg')$$,'row-level security','no se sube a la carpeta de otra cuenta');
select t.fails($$select t.trabajo('Otro título','Uno.')$$,'duplicate_submission','no se repite el mismo trabajo');
select t.fails($$select t.trabajo('Otro título','Eres un p3nd3jo.')$$,'forbidden_language','el filtro de palabras también revisa los trabajos');
insert into t.v values('dos',to_jsonb(t.trabajo('Segundo','Dos.'))),('tres',to_jsonb(t.trabajo('Tercero','Tres.')));
select t.fails($$select t.trabajo('Cuarto','Cuatro.')$$,'daily_submission_limit','tres trabajos al día');
select public.delete_content('work',(j#>>'{}')::uuid) from t.v where k='dos';
select t.ok(public.work_quota()='daily_submission_limit','borrar no devuelve el lugar');
reset role; update public.work_submission_log set created_at=created_at-interval '2 days'; set role authenticated;
select t.ok(public.work_quota() is null,'al día siguiente se puede enviar otra vez');
insert into t.v values('p1',to_jsonb(t.trabajo('Privado uno','P1.','private'))),('p2',to_jsonb(t.trabajo('Privado dos','P2.','private'))),('p3',to_jsonb(t.trabajo('Privado tres','P3.','private')));
select public.set_work_visibility((j#>>'{}')::uuid,'public') from t.v where k in('p1','p2');
select t.fails(format('select public.set_work_visibility(%L,%L)',j#>>'{}','public'),'pending_submission_limit','tres en espera como máximo, también al hacer público uno privado') from t.v where k='p3';
reset role; update public.work_submission_log set created_at=created_at-interval '2 days'; set role authenticated;
select t.fails($$select t.trabajo('Quinto','Cinco.')$$,'pending_submission_limit','con tres en espera no se envía otro público');
select t.ok(public.work_quota(false) is null,'uno privado sí se puede enviar');
reset role; insert into public.work_submission_log(author_id,created_at) select '00000000-0000-0000-0000-000000000002',now()-interval '5 days' from generate_series(1,4); set role authenticated;
select t.fails($$select t.trabajo('Sexto','Seis.','private')$$,'monthly_submission_limit','diez trabajos cada 30 días');
insert into storage.objects(bucket_id,name) select 'work-files','00000000-0000-0000-0000-000000000002/f'||n||'.jpg' from generate_series(1,11) n;
insert into storage.objects(bucket_id,name) values('work-files','00000000-0000-0000-0000-000000000002/f12.jpg');
select t.fails($$insert into storage.objects(bucket_id,name) values('work-files','00000000-0000-0000-0000-000000000002/f13.jpg')$$,'row-level security','doce archivos al día');
reset role; update storage.objects set created_at=now()-interval '2 days',metadata='{"size":9000000}' where bucket_id='work-files'; set role authenticated;
select t.fails($$insert into storage.objects(bucket_id,name) values('work-files','00000000-0000-0000-0000-000000000002/f14.jpg')$$,'row-level security','100 MB por cuenta');
reset role; insert into public.member_profiles(user_id,banned) values('00000000-0000-0000-0000-000000000003',true) on conflict(user_id) do update set banned=true; set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-000000000003',false);
select t.fails($$select public.submit_work('Suspendida','development',repeat('Motivación ',4),repeat('Preparación paso a paso. ',4))$$,'account_suspended','una cuenta suspendida no envía trabajos, tampoco por la función anterior');
reset role; update public.member_profiles set banned=false; set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select t.ok((select count(t.trabajo('Del equipo '||n,'Equipo '||n||'.'))=5 from generate_series(1,5) n) and (select count(*)=1 from public.community_works()),'el equipo no tiene límite, pero sus trabajos también esperan aprobación');
select public.delete_content('work',id) from public.work_submissions where title<>'Fermento de cáscara';
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
select public.set_mark('work',id::text,'like',true) from public.community_works(); select public.set_mark('work',id::text,'like',true) from public.community_works();
select t.ok((select likes=1 and liked and not saved from public.community_works('liked')),'me gusta cuenta una vez y filtra');
select t.ok((select count(*)=0 from public.community_works('saved')),'filtro de guardados');

-- Cobros de Apple: una compra, una cuenta, y el recibo más nuevo manda.
reset role;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-0000-0000-0000000000a1','iphone@ejemplo.com',now()),('00000000-0000-0000-0000-0000000000a2','otra@ejemplo.com',now());
create function t.apple(claimant text,buyer text,external text,expires interval,purchased interval,signed interval,revoked boolean default false,renews boolean default null,product text default 'anual') returns text language sql as $$
  select public.apple_apply(('00000000-0000-0000-0000-0000000000'||claimant)::uuid,('00000000-0000-0000-0000-0000000000'||buyer)::uuid,'com.balcondelzocalo.idbalcon.'||product,external,case when product='libro' then null else date_trunc('day',now())+expires end,revoked,renews,date_trunc('day',now())+purchased,date_trunc('day',now())+signed) $$;
create function t.acceso(external text) returns public.entitlements language sql as $$ select e from public.entitlements e where e.source='apple' and e.external_id=external $$;
grant usage on schema t to service_role;
select t.ok(t.apple('a1','a1','c1','1 year','0','0',product=>'inventado')='unknown_product','Apple: un producto sin registrar no da acceso');
select t.ok(t.apple('a1','a1','c1','1 month','-1 day','-1 day')='ok','Apple: la compra da acceso');
select t.ok((t.acceso('c1')).renews and (t.acceso('c1')).user_id='00000000-0000-0000-0000-0000000000a1','Apple: queda ligada a quien compró');
select t.ok(t.apple('a2','a1','c1','1 month','-1 day','-1 day')='other_account','Apple: otra cuenta no puede quedarse la compra');
select t.ok(t.apple(null,'a1','c1','1 month','-1 day','-1 hour',renews=>false)='ok' and not (t.acceso('c1')).renews,'Apple: el aviso de cancelación se anota');
select t.ok(t.apple('a1','a1','c1','1 month','-1 day','0')='ok' and not (t.acceso('c1')).renews,'Apple: abrir la app no borra la cancelación');
select t.apple(null,'a1','c1','2 months','1 day','1 day',renews=>true);
select t.ok((t.acceso('c1')).renews and (t.acceso('c1')).expires_at>now()+interval '50 days','Apple: la renovación alarga el acceso');
select t.apple(null,'a1','c1','1 month','-1 day','2 days',true,false);
select t.ok(not (t.acceso('c1')).revoked,'Apple: reembolsar un periodo viejo no quita el actual');
select t.apple(null,'a1','c1','2 months','1 day','3 days',true,false);
select t.ok((t.acceso('c1')).revoked,'Apple: el reembolso retira el acceso');
select t.apple('a1','a1','c1','2 months','1 day','1 day');
select t.ok((t.acceso('c1')).revoked,'Apple: un recibo anterior al reembolso no lo deshace');
select t.apple(null,'a1','c1','2 months','1 day','4 days',false,true);
select t.ok(not (t.acceso('c1')).revoked,'Apple: si Apple revierte el reembolso, vuelve el acceso');
select t.ok(t.apple(null,null,'c2','1 year','0','0',renews=>true)='unclaimed','Apple: código canjeado fuera de la app espera a su dueño');
select t.ok(t.apple('a2',null,'c2','1 year','0','0')='ok' and t.apple('a1',null,'c2','1 year','0','0')='other_account','Apple: lo reclama la primera cuenta y nadie más');
select t.apple('a1','a1','c4','-10 days','-40 days','-40 days');
select t.ok(t.apple('a2','a2','c4','1 month','0','0')='ok' and (t.acceso('c4')).user_id='00000000-0000-0000-0000-0000000000a2','Apple: volver a pagar desde otra cuenta da acceso a quien pagó');
select t.ok(t.apple('a1','a1','c4','-10 days','-40 days','1 hour')='other_account' and (t.acceso('c4')).user_id='00000000-0000-0000-0000-0000000000a2','Apple: el recibo viejo no se la quita');
select t.ok(t.apple('a1','a1','c3','0','0','0',product=>'libro')='ok' and (t.acceso('c3')).expires_at is null and (t.acceso('c3')).product_id='libro-pdf' and not (t.acceso('c3')).renews,'Apple: el libro es para siempre');
select t.ok(public.stripe_checkout_context('00000000-0000-0000-0000-0000000000a1','suscripcion-anual')->>'error'='already_owned','quien paga en Apple no paga otra vez en la web');
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-0000000000a1',false);
select t.ok((public.my_account()->>'subscribed')::boolean and public.has_access('libro-pdf'),'lo comprado en el iPhone se abre en la web');
select t.fails($$select public.apple_apply(auth.uid(),auth.uid(),'com.balcondelzocalo.idbalcon.anual','x',now()+interval '1 year',false,true,now(),now())$$,'permission denied','nadie se regala acceso desde la app');
select public.delete_my_account('ELIMINAR'); reset role;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-0000-0000-0000000000a3','iphone@ejemplo.com',now());
select t.ok(t.apple('a3','a1','c1','2 months','1 day','5 days')='ok','Apple: quien borró su cuenta recupera su compra en la nueva');

-- Conteo de suscripciones: una por persona, y lo pagado aparte de lo regalado.
delete from public.entitlements;
insert into public.entitlements(user_id,product_id,source,external_id,expires_at,renews,revoked) select ('00000000-0000-0000-0000-0000000000'||who)::uuid,product,source,'conteo'||n,now()+ends,renews,revoked from (values
 (1,'01','suscripcion','regalo',interval '1 year',false,false),(2,'01','suscripcion','stripe',interval '1 month',true,false),(3,'02','suscripcion','regalo',interval '1 year',false,false),
 (4,'03','suscripcion','admin',interval '1 month',false,false),(5,'05','suscripcion','apple',interval '1 month',false,false),(6,'07','suscripcion','stripe',interval '-1 day',true,false),
 (7,'0a','suscripcion','stripe',interval '1 year',true,true),(8,'a2','libro-pdf','stripe',null,false,false)) v(n,who,product,source,ends,renews,revoked);
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select t.ok(public.admin_subscriptions()-'items'='{"total":4,"stripe":1,"apple":1,"regalo":1,"admin":1,"ending":1}','cuenta activas por origen, sin repetir personas, vencidas, reembolsadas ni libros');
select t.ok(jsonb_array_length(public.admin_subscriptions()->'items')=4 and public.admin_subscriptions()->'items' @> '[{"name":"Ana","source":"stripe","renews":true}]','la lista dice quién y de dónde viene');
reset role; delete from public.entitlements; set role authenticated;
select t.ok(public.admin_subscriptions()='{"total":0,"stripe":0,"apple":0,"regalo":0,"admin":0,"ending":0,"items":[]}','sin suscripciones responde ceros');
reset role;
select 'TODO BIEN' resultado;
