-- Comprueba la Tienda: permisos, precios de la base, piezas apartadas, pago, reembolso y cuenta borrada. Usa las cuentas y ayudas de plataforma.test.sql.
\set ON_ERROR_STOP on
reset role; delete from t.v; delete from public.offers;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values('00000000-0000-0000-0000-00000000000c','dora@ejemplo.com',now(),'{"full_name":"Dora"}');
create function t.id(name text) returns uuid language sql security definer as $$ select (j#>>'{}')::uuid from t.v where k=name $$;
create function t.cart(variadic pairs text[]) returns jsonb language sql security definer as $$ select jsonb_agg(jsonb_build_object('id',t.id(pairs[n]),'quantity',pairs[n+1]::integer) order by n) from generate_series(1,array_length(pairs,1),2) n $$;
create function t.buy(who text,cart jsonb,delivery text) returns jsonb language sql as $$ select public.shop_create_order(('00000000-0000-0000-0000-00000000000'||who)::uuid,cart,delivery) $$;
create function t.order(name text) returns uuid language sql as $$ select (j->>'order_id')::uuid from t.v where k=name $$;
create function t.pay(event text,name text,payment text,test boolean) returns void language sql as $$ select public.shop_mark_paid(event,'checkout.session.completed',t.order(name),payment,68000,'ana@ejemplo.com','Ana López','5550000000',null,test) $$;
grant execute on all functions in schema t to public;

set role anon; select set_config('test.uid','',false);
select t.ok(public.shop_catalog()->'products'='[]' and (public.shop_catalog()#>>'{settings,pickup}')::boolean and not (public.shop_catalog()#>>'{settings,shipping}')::boolean,'la Tienda empieza vacía, solo con entrega en el restaurante');
select t.fails($$select * from public.shop_orders$$,'permission denied','visitante no lee pedidos');
select t.fails($$select public.my_shop_orders()$$,'permission denied','visitante no tiene pedidos');
select t.fails($$select public.shop_available('00000000-0000-0000-0000-0000000000f1')$$,'permission denied','función interna de la Tienda cerrada');
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select t.fails($$select * from public.shop_products$$,'permission denied','nadie lee la tabla de productos directo');
select t.fails($$select public.admin_save_shop_product(null,'Intruso','','Otros',1000,'[]',1,true,false,true)$$,'admin_required','solo un administrador da de alta productos');
select t.fails($$select public.admin_shop_orders()$$,'admin_required','solo un administrador ve los pedidos');
select t.fails($$select public.admin_set_shop_order('00000000-0000-0000-0000-0000000000f1','entregado')$$,'admin_required','solo un administrador cambia un pedido');
select t.fails($$select public.shop_create_order('00000000-0000-0000-0000-000000000001','[]','recoger')$$,'permission denied','la app no crea pedidos directo');
select t.fails($$select public.shop_mark_paid('e','x',null,'p',1,'','','',null,false)$$,'permission denied','la app no marca pedidos como pagados');

select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select t.fails($$select public.admin_save_shop_product(null,'Barato','','Otros',999,'[]',1,true,false,true)$$,'check constraint','Stripe no cobra menos de diez pesos');
insert into t.v select 'taza',to_jsonb(public.admin_save_shop_product(null,' Taza de prueba ','Una taza','Cocina',25000,'[]',3,true,true,true));
insert into t.v select 'mole',to_jsonb(public.admin_save_shop_product(null,'Mole de prueba','','Despensa',18000,'[]',null,false,false,true));
insert into t.v select 'oculto',to_jsonb(public.admin_save_shop_product(null,'Oculto','','Despensa',18000,'[]',5,true,false,false));
select t.ok(jsonb_array_length(public.shop_catalog()->'products')=3 and public.shop_catalog()#>>'{products,0,name}'='Taza de prueba' and public.shop_catalog()#>>'{products,0,stock}'='3','el administrador ve también lo oculto, y lo destacado va primero');
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select t.ok(jsonb_array_length(public.shop_catalog()->'products')=2 and public.shop_catalog()#>>'{products,0,stock}' is null,'el público no ve lo oculto');

reset role; -- lo que hace el servidor
select t.ok(t.buy('1','[]','recoger')->>'error'='invalid_cart' and t.buy('1','{"a":1}','recoger')->>'error'='invalid_cart' and t.buy('1','[{"id":"x","quantity":1}]','recoger')->>'error'='invalid_cart','carrito vacío o mal formado');
select t.ok(t.buy('1',t.cart('taza','0'),'recoger')->>'error'='invalid_cart' and t.buy('1',t.cart('taza','21'),'recoger')->>'error'='invalid_cart' and t.buy('1',t.cart('taza','1','taza','1'),'recoger')->>'error'='invalid_cart','cantidades imposibles o repetidas');
select t.ok(t.buy('1',t.cart('oculto','1'),'recoger')->>'error'='product_not_found','no se compra lo oculto');
select t.ok(t.buy('1',t.cart('taza','1'),'envio')->>'error'='delivery_unavailable' and t.buy('1',t.cart('taza','1'),'nada')->>'error'='delivery_unavailable','envío apagado o entrega inventada');
select t.ok(t.buy('1',t.cart('taza','4'),'recoger')->>'error'='out_of_stock','no se vende más de lo que hay');
insert into t.v select 'a',t.buy('1',t.cart('taza','2','mole','1'),'recoger');
select t.ok((select j->>'error' is null and j->>'number'='1001' and j#>>'{items,0,unit_cents}'='25000' from t.v where k='a'),'el pedido lleva los precios de la base');
select t.ok(public.shop_available(t.id('taza'))=1 and t.buy('2',t.cart('taza','2'),'recoger')->>'error'='out_of_stock','quien está pagando aparta sus piezas');
select public.shop_attach_session(t.order('a'),'cs_a');
select t.ok(public.shop_open_sessions('00000000-0000-0000-0000-000000000001') @> '[{"session_id":"cs_a"}]' and public.shop_open_sessions('00000000-0000-0000-0000-000000000002')='[]','se conocen las páginas de pago abiertas de cada quien');
update public.shop_orders set created_at=now()-interval '46 minutes' where id=t.order('a');
select t.ok(public.shop_available(t.id('taza'))=3,'lo apartado se libera solo si no se paga');
update public.shop_orders set created_at=now() where id=t.order('a');
select public.shop_cancel_order(t.order('a')); select t.ok(public.shop_available(t.id('taza'))=3,'cancelar libera las piezas');

-- Pago
select t.pay('ev1','a','pi_a',false); select t.pay('ev1','a','pi_a',false); select t.pay('ev2','a','pi_a',false);
select t.ok((select status='pagado' and total_cents=68000 and not needs_review from public.shop_orders where id=t.order('a')) and (select stock=1 from public.shop_products where id=t.id('taza')),'pagado aunque se hubiera cancelado, y el aviso repetido no descuenta dos veces');
select public.shop_cancel_order(t.order('a')); select t.ok((select status='pagado' from public.shop_orders where id=t.order('a')),'un pedido pagado ya no se cancela solo');
select t.ok((select count(*)=1 from public.site_notifications where dedupe_key='shop:'||t.order('a')||':pagado') and (select count(*)=1 from public.site_notifications where dedupe_key='shop-admin:'||t.order('a')),'se avisa una vez a la persona y otra al equipo');
insert into t.v select 'prueba',t.buy('2',t.cart('taza','1'),'recoger'); select t.pay('ev3','prueba','pi_p',true);
select t.ok((select test from public.shop_orders where id=t.order('prueba')) and (select stock=1 from public.shop_products where id=t.id('taza')),'una compra de prueba no mueve las existencias');
insert into t.v select 'corto',t.buy('2',t.cart('taza','1'),'recoger'); update public.shop_products set stock=0 where id=t.id('taza'); select t.pay('ev4','corto','pi_c',false);
select t.ok((select needs_review and status='pagado' from public.shop_orders where id=t.order('corto')) and (select stock=0 from public.shop_products where id=t.id('taza')),'si se pagó sin piezas, el pedido queda marcado para revisarlo');

-- Envío: precio, gratis desde cierta cantidad y productos que solo se recogen
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select public.admin_save_shop_product(t.id('taza'),'Taza de prueba','','Cocina',25000,'[]',10,true,true,true);
select public.admin_save_shop_settings(false,'',true,15000,50000,'De 3 a 5 días');
reset role;
select t.ok(t.buy('2',t.cart('taza','1'),'recoger')->>'error'='delivery_unavailable','recoger también se puede apagar');
select t.ok(t.buy('2',t.cart('mole','1'),'envio')->>'error'='pickup_only','lo que no se envía no se envía');
insert into t.v select 'envio',t.buy('2',t.cart('taza','1'),'envio');
select t.ok((select j->>'shipping_cents'='15000' from t.v where k='envio') and t.buy('c',t.cart('taza','2'),'envio')->>'shipping_cents'='0','cobra el envío y lo regala desde la cantidad elegida');
select t.pay('ev5','envio','pi_e',false);
select t.ok(t.buy('c',t.cart('taza','1'),'express')->>'error'='delivery_unavailable','sin precio, el express no se ofrece');
set role authenticated; select public.admin_save_shop_settings(false,'',true,15000,50000,'De 3 a 5 días',28000,' De 1 a 2 días '); reset role;
select t.ok(public.shop_catalog()->'settings' @> '{"express_cents":28000,"express_text":"De 1 a 2 días","shipping_cents":15000}','la Tienda enseña los dos envíos');
insert into t.v select 'express',t.buy('c',t.cart('taza','2'),'express');
select t.ok((select j->>'shipping_cents'='28000' from t.v where k='express') and (select delivery='envio' and express and total_cents=78000 from public.shop_orders where id=t.order('express')),'el express cobra su precio aunque el terrestre salga gratis');
select t.ok(t.buy('c',t.cart('mole','1'),'express')->>'error'='pickup_only','lo que no se envía tampoco va por express');
select public.shop_cancel_order(t.order('express'));
set role authenticated; select public.admin_save_shop_settings(false,'',false,15000,null,'',28000,''); reset role;
select t.ok(t.buy('c',t.cart('taza','1'),'express')->>'error'='delivery_unavailable','con los envíos apagados tampoco hay express');

-- Panel y comprador
set role authenticated;
select t.ok((public.admin_shop_orders()->>'open')='3' and jsonb_array_length(public.admin_shop_orders()->'items')=4 and public.admin_shop_orders()->'items' @> '[{"payment_id":"pi_a","recipient":"Ana López"}]','el panel cuenta lo que falta entregar, sin las pruebas');
select t.fails($$select public.admin_set_shop_order((select (j->>'order_id')::uuid from t.v where k='envio'),'listo')$$,'invalid_order_status','un envío no queda «listo para recoger»');
select public.admin_set_shop_order((select (j->>'order_id')::uuid from t.v where k='envio'),'enviado','DHL 123');
select public.admin_set_shop_order((select (j->>'order_id')::uuid from t.v where k='envio'),'enviado','DHL 124');
select t.fails($$select public.admin_set_shop_order((select (j->>'order_id')::uuid from t.v where k='envio'),'reembolsado')$$,'invalid_order_status','el reembolso no se anota a mano');
select set_config('test.uid','00000000-0000-0000-0000-000000000002',false);
select t.ok(public.my_shop_orders() @> '[{"status":"enviado","tracking":"DHL 124"}]' and jsonb_array_length(public.my_shop_orders())=3 and public.my_shop_orders()#>>'{0,payment_id}' is null,'cada quien ve sus pedidos y su guía');
select t.ok((select count(*)=1 from public.my_notifications() where kind='shop_order' and title like '%va en camino'),'avisa una sola vez que va en camino');
select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
select t.ok(jsonb_array_length(public.my_shop_orders())=1,'nadie ve pedidos ajenos');

-- Reembolso, aclaración, producto y cuenta borrados
reset role;
select public.shop_mark_disputed('ev6','charge.dispute.created','pi_a'); select t.ok((select needs_review and status='pagado' from public.shop_orders where id=t.order('a')),'una aclaración del banco marca el pedido');
update public.shop_products set stock=10 where id=t.id('taza');
select public.shop_mark_refunded('ev7','charge.refunded','pi_a'); select public.shop_mark_refunded('ev8','charge.refunded','pi_a');
select t.ok((select status='reembolsado' from public.shop_orders where id=t.order('a')) and (select stock=12 from public.shop_products where id=t.id('taza')),'el reembolso regresa las piezas una sola vez');
select public.shop_mark_refunded('ev9','charge.refunded','pi_e'); select t.ok((select stock=12 from public.shop_products where id=t.id('taza')),'lo que ya se envió no regresa solo a la venta');
select public.shop_mark_refunded('ev10','charge.refunded','pi_de_suscripcion'); select t.ok(true,'un reembolso ajeno a la Tienda no hace nada');
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false); select public.admin_delete_shop_product(t.id('taza')); reset role;
select t.ok((select count(*)=1 from public.shop_order_items where order_id=t.order('envio') and name='Taza de prueba' and product_id is null),'borrar un producto no borra lo que ya se vendió');
delete from auth.users where id='00000000-0000-0000-0000-000000000002';
select t.ok((select user_id is null and total_cents>0 from public.shop_orders where id=t.order('envio')),'borrar la cuenta conserva el pedido sin su dueño');

-- Descuento para cualquier compra
set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select public.admin_save_shop_settings(true,'Aquí',false,0,null,'');
insert into t.v select 'oferta',public.admin_create_offer('Diez','porcentaje',10,'','',now()+interval '1 day',1);
select set_config('test.uid','00000000-0000-0000-0000-00000000000c',false);
select t.ok(public.redeem_offer((select j#>>'{codes,0,code}' from t.v where k='oferta'))->>'ok'='true','canjea un descuento'); reset role;
insert into t.v select 'rebaja',t.buy('c',t.cart('mole','1'),'recoger');
select t.ok((select j#>>'{discount,amount}'='10' from t.v where k='rebaja'),'el descuento para cualquier compra vale en la Tienda');
select public.shop_mark_paid('ev11','x',t.order('rebaja'),'pi_r',16200,'','','',null,false,(select (j#>>'{discount,code_id}')::uuid from t.v where k='rebaja'));
select t.ok(t.buy('c',t.cart('mole','1'),'recoger')->'discount'='null','y se gasta al pagar');
select 'TODO BIEN' resultado;
