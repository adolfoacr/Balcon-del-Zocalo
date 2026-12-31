-- I+D Balcón · Tienda: productos físicos, entregas y pedidos. Se cobra con Stripe en todas las versiones de la app.
-- Ejecutar después de plataforma.sql. Se puede ejecutar más de una vez: no borra productos ni pedidos.
-- La app nunca escribe aquí directo: el administrador usa funciones que comprueban quién es, y los pedidos
-- los crea y los marca como pagados únicamente el servidor.

-- ───────────── Productos y entregas ─────────────
create table if not exists public.shop_products(
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 2 and 100),
  description text not null default '' check(length(description)<=3000),
  category text not null check(length(category) between 2 and 40),
  price_cents integer not null check(price_cents between 1000 and 10000000),
  currency text not null default 'mxn' check(currency ~ '^[a-z]{3}$'),
  photos jsonb not null default '[]' check(jsonb_typeof(photos)='array' and jsonb_array_length(photos)<=8 and octet_length(photos::text)<=20000),
  stock integer check(stock is null or stock between 0 and 100000), -- null: sin límite de piezas
  ships boolean not null default true,                               -- false: solo se recoge en el restaurante
  featured boolean not null default false, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.shop_settings(
  id integer primary key default 1 check(id=1),
  pickup boolean not null default true,
  pickup_text text not null default 'Balcón del Zócalo, Av. 5 de Mayo 61, Centro Histórico, Ciudad de México' check(length(pickup_text)<=300),
  shipping boolean not null default false,
  shipping_cents integer not null default 0 check(shipping_cents between 0 and 1000000),
  free_from_cents integer check(free_from_cents is null or free_from_cents between 0 and 10000000), -- null: el envío nunca es gratis
  shipping_text text not null default '' check(length(shipping_text)<=300),
  updated_at timestamptz not null default now()
);
-- shipping_* es el envío terrestre. El express es opcional y nunca es gratis; express_cents null: no se ofrece.
alter table public.shop_settings add column if not exists express_cents integer check(express_cents is null or express_cents between 0 and 1000000);
alter table public.shop_settings add column if not exists express_text text not null default '' check(length(express_text)<=300);
insert into public.shop_settings(id) values(1) on conflict do nothing;

-- ───────────── Pedidos ─────────────
-- pendiente: se abrió la página de pago y aún no se paga. Aparta las piezas un rato corto y después se ignora.
create table if not exists public.shop_orders(
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity(start with 1001) unique,
  user_id uuid references auth.users(id) on delete set null, -- el pedido se conserva aunque la persona borre su cuenta
  status text not null default 'pendiente' check(status in('pendiente','cancelado','pagado','preparando','listo','enviado','entregado','reembolsado')),
  delivery text not null check(delivery in('recoger','envio')),
  subtotal_cents integer not null, shipping_cents integer not null default 0, total_cents integer not null, currency text not null,
  email text not null default '', recipient text not null default '', phone text not null default '', address jsonb,
  tracking text not null default '' check(length(tracking)<=200),
  session_id text, payment_id text,
  test boolean not null default false,       -- se pagó con las claves de prueba de Stripe: no hay dinero ni se entrega nada
  needs_review boolean not null default false, -- se pagó sin piezas suficientes o el banco abrió una aclaración
  created_at timestamptz not null default now(), paid_at timestamptz, updated_at timestamptz not null default now()
);
alter table public.shop_orders add column if not exists express boolean not null default false; -- solo si delivery='envio'
create index if not exists shop_orders_user on public.shop_orders(user_id,created_at desc);
create index if not exists shop_orders_recent on public.shop_orders(status,created_at desc);
create unique index if not exists shop_orders_payment on public.shop_orders(payment_id) where payment_id is not null;
-- Nombre y precio se copian al pedido: cambiar el producto después no cambia lo que alguien ya compró.
create table if not exists public.shop_order_items(
  order_id uuid not null references public.shop_orders(id) on delete cascade,
  position integer not null, product_id uuid references public.shop_products(id) on delete set null,
  name text not null, unit_cents integer not null, quantity integer not null check(quantity between 1 and 20),
  primary key(order_id,position)
);
create index if not exists shop_order_items_product on public.shop_order_items(product_id);

-- Piezas que se pueden vender ahora: las que hay menos las apartadas por quien está pagando.
-- La página de pago caduca a los 31 minutos (supabase/functions/pagos); pasados 45 ya no aparta nada.
create or replace function public.shop_available(p_product uuid) returns integer
language sql volatile security definer set search_path='' as $$
  select case when p.stock is null then null else greatest(0,p.stock-coalesce((select sum(i.quantity) from public.shop_order_items i join public.shop_orders o on o.id=i.order_id
    where i.product_id=p.id and o.status='pendiente' and o.created_at>now()-interval '45 minutes'),0))::integer end
  from public.shop_products p where p.id=p_product;
$$;
create or replace function public.shop_order_json(o public.shop_orders) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',o.id,'number',o.number,'status',o.status,'delivery',o.delivery,'express',o.express,'subtotal_cents',o.subtotal_cents,'shipping_cents',o.shipping_cents,'total_cents',o.total_cents,
    'currency',o.currency,'tracking',o.tracking,'test',o.test,'paid_at',o.paid_at,
    'items',coalesce((select jsonb_agg(jsonb_build_object('product_id',i.product_id,'name',i.name,'unit_cents',i.unit_cents,'quantity',i.quantity) order by i.position) from public.shop_order_items i where i.order_id=o.id),'[]'::jsonb));
$$;

-- Lo que ve la Tienda. Los administradores reciben también los productos ocultos.
create or replace function public.shop_catalog() returns jsonb
language sql volatile security definer set search_path='' as $$
  select jsonb_build_object(
    'settings',(select to_jsonb(s)-'id'-'updated_at' from public.shop_settings s where s.id=1),
    'products',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'description',p.description,'category',p.category,'price_cents',p.price_cents,'currency',p.currency,'photos',p.photos,
      'stock',case when public.is_site_admin() then p.stock end,'available',public.shop_available(p.id),'ships',p.ships,'featured',p.featured,'active',p.active,'created_at',p.created_at)
      order by p.featured desc,p.created_at desc) from (select * from public.shop_products where active or public.is_site_admin() order by featured desc,created_at desc limit 500) p),'[]'::jsonb));
$$;
create or replace function public.my_shop_orders() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(public.shop_order_json(o) order by o.paid_at desc),'[]'::jsonb)
  from (select * from public.shop_orders where user_id=auth.uid() and status not in('pendiente','cancelado') order by paid_at desc limit 50) o;
$$;

-- ───────────── Administración ─────────────
create or replace function public.admin_save_shop_product(p_id uuid,p_name text,p_description text,p_category text,p_price_cents integer,p_photos jsonb,p_stock integer,p_ships boolean,p_featured boolean,p_active boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
  perform public.require_admin();
  insert into public.shop_products(id,name,description,category,price_cents,photos,stock,ships,featured,active)
  values(coalesce(p_id,gen_random_uuid()),trim(p_name),trim(coalesce(p_description,'')),trim(p_category),p_price_cents,coalesce(p_photos,'[]'::jsonb),p_stock,p_ships,p_featured,p_active)
  on conflict(id) do update set name=excluded.name,description=excluded.description,category=excluded.category,price_cents=excluded.price_cents,photos=excluded.photos,stock=excluded.stock,
    ships=excluded.ships,featured=excluded.featured,active=excluded.active,updated_at=now()
  returning id into saved;
  return saved;
end $$;
create or replace function public.admin_delete_shop_product(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$ begin perform public.require_admin(); delete from public.shop_products where id=p_id; end $$;
drop function if exists public.admin_save_shop_settings(boolean,text,boolean,integer,integer,text); -- la versión sin express
create or replace function public.admin_save_shop_settings(p_pickup boolean,p_pickup_text text,p_shipping boolean,p_shipping_cents integer,p_free_from_cents integer,p_shipping_text text,p_express_cents integer default null,p_express_text text default '') returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.require_admin();
  update public.shop_settings set pickup=p_pickup,pickup_text=trim(coalesce(p_pickup_text,'')),shipping=p_shipping,shipping_cents=coalesce(p_shipping_cents,0),free_from_cents=p_free_from_cents,shipping_text=trim(coalesce(p_shipping_text,'')),
    express_cents=p_express_cents,express_text=trim(coalesce(p_express_text,'')),updated_at=now() where id=1;
end $$;
-- p_open: solo lo que falta entregar. Los pendientes de pago no son pedidos todavía.
create or replace function public.admin_shop_orders(p_open boolean default true,p_take integer default 50,p_skip integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'open',(select count(*) from public.shop_orders where status in('pagado','preparando','listo','enviado') and not test),
    'items',coalesce((select jsonb_agg(public.shop_order_json(o)||jsonb_build_object('email',o.email,'recipient',o.recipient,'phone',o.phone,'address',o.address,'payment_id',o.payment_id,'needs_review',o.needs_review) order by o.paid_at desc)
      from (select * from public.shop_orders where status in('pagado','preparando','listo','enviado') or (not p_open and status in('entregado','reembolsado'))
        order by paid_at desc limit greatest(1,least(coalesce(p_take,50),100)) offset greatest(0,coalesce(p_skip,0))) o),'[]'::jsonb));
end $$;
-- El reembolso no se anota a mano: llega solo cuando se devuelve el dinero en Stripe.
create or replace function public.admin_set_shop_order(p_order uuid,p_status text,p_tracking text default '') returns void
language plpgsql security definer set search_path='' as $$
declare o public.shop_orders;
begin
  perform public.require_admin();
  select * into o from public.shop_orders where id=p_order for update;
  if o.id is null or o.status not in('pagado','preparando','listo','enviado','entregado') or p_status not in('pagado','preparando','entregado',(case o.delivery when 'envio' then 'enviado' else 'listo' end)) then
    raise exception 'invalid_order_status' using errcode='22023';
  end if;
  update public.shop_orders set status=p_status,tracking=trim(coalesce(p_tracking,'')),needs_review=false,updated_at=now() where id=p_order;
  if p_status<>o.status and o.user_id is not null and p_status in('listo','enviado') then
    perform public.notify_safe('user',o.user_id,'shop_order','Tu pedido '||o.number||case p_status when 'listo' then ' ya está listo para recoger' else ' va en camino' end,
      case when p_status='listo' then (select pickup_text from public.shop_settings where id=1) when trim(coalesce(p_tracking,''))<>'' then 'Guía: '||trim(p_tracking) else '' end,'#cuenta',auth.uid(),'shop:'||o.id||':'||p_status);
  end if;
end $$;

-- ───────────── Pagos: solo lo llama el servidor (service_role) ─────────────
-- Páginas de pago que la misma persona dejó abiertas: se cierran antes de abrir otra, para que no pague dos veces.
create or replace function public.shop_open_sessions(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('order_id',id,'session_id',session_id)),'[]'::jsonb) from public.shop_orders where user_id=p_user and status='pendiente' and created_at>now()-interval '45 minutes';
$$;
create or replace function public.shop_cancel_order(p_order uuid) returns void
language sql security definer set search_path='' as $$ update public.shop_orders set status='cancelado',updated_at=now() where id=p_order and status='pendiente'; $$;
create or replace function public.shop_attach_session(p_order uuid,p_session text) returns void
language sql security definer set search_path='' as $$ update public.shop_orders set session_id=p_session,updated_at=now() where id=p_order; $$;
-- Crea el pedido con los precios de la base y aparta las piezas. Lo que manda el teléfono es solo qué, cuántas y cómo se entregan:
-- 'recoger', 'envio' (terrestre) o 'express'.
create or replace function public.shop_create_order(p_user uuid,p_items jsonb,p_delivery text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.shop_settings; line record; made public.shop_orders; free integer; d record; subtotal bigint := 0; shipping integer := 0; lines jsonb := '[]'; money text;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then return jsonb_build_object('error','invalid_cart'); end if;
  if exists(select 1 from jsonb_array_elements(p_items) x where coalesce(x->>'id','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or coalesce(x->>'quantity','') !~ '^[0-9]{1,2}$' or (x->>'quantity')::integer not between 1 and 20)
    or (select count(distinct x->>'id')<>count(*) from jsonb_array_elements(p_items) x) then return jsonb_build_object('error','invalid_cart'); end if;
  if exists(select 1 from public.member_profiles where user_id=p_user and banned) then return jsonb_build_object('error','account_suspended'); end if;
  select * into s from public.shop_settings where id=1;
  if ((p_delivery='recoger' and s.pickup) or (p_delivery='envio' and s.shipping) or (p_delivery='express' and s.shipping and s.express_cents is not null)) is not true then return jsonb_build_object('error','delivery_unavailable'); end if;
  -- Siempre en el mismo orden, para que dos compras a la vez no se queden esperando una a la otra.
  perform 1 from public.shop_products where id in(select (x->>'id')::uuid from jsonb_array_elements(p_items) x) order by id for update;
  for line in select (x.item->>'id')::uuid id,(x.item->>'quantity')::integer quantity,p.name,p.price_cents,p.currency,p.active,p.ships from jsonb_array_elements(p_items) with ordinality x(item,place)
    left join public.shop_products p on p.id=(x.item->>'id')::uuid order by x.place loop
    if line.active is not true then return jsonb_build_object('error','product_not_found'); end if;
    if p_delivery<>'recoger' and not line.ships then return jsonb_build_object('error','pickup_only'); end if;
    free := public.shop_available(line.id);
    if free<line.quantity then return jsonb_build_object('error','out_of_stock'); end if;
    if money is not null and money<>line.currency then return jsonb_build_object('error','invalid_cart'); end if;
    money := line.currency; subtotal := subtotal+line.price_cents*line.quantity;
    lines := lines||jsonb_build_object('product_id',line.id,'name',line.name,'unit_cents',line.price_cents,'quantity',line.quantity);
  end loop;
  if subtotal>90000000 then return jsonb_build_object('error','invalid_cart'); end if;
  if p_delivery='express' then shipping := s.express_cents;
  elsif p_delivery='envio' and (s.free_from_cents is null or subtotal<s.free_from_cents) then shipping := s.shipping_cents; end if;
  insert into public.shop_orders(user_id,delivery,express,subtotal_cents,shipping_cents,total_cents,currency)
    values(p_user,case p_delivery when 'recoger' then 'recoger' else 'envio' end,p_delivery='express',subtotal,shipping,subtotal+shipping,money) returning * into made;
  insert into public.shop_order_items(order_id,position,product_id,name,unit_cents,quantity) select made.id,l.place,(l.item->>'product_id')::uuid,l.item->>'name',(l.item->>'unit_cents')::integer,(l.item->>'quantity')::integer from jsonb_array_elements(lines) with ordinality l(item,place);
  -- Un descuento para «cualquier compra» también vale aquí. Se gasta al pagar, igual que en la suscripción.
  select c.id,f.benefit,f.amount into d from public.offer_codes c join public.offers f on f.id=c.offer_id
    where c.redeemed_by=p_user and c.status='canjeado' and c.used_in_payment is null and f.benefit in('porcentaje','monto') and f.active and f.expires_at>now() and f.product_id=''
    order by case f.benefit when 'porcentaje' then subtotal*f.amount/100 else f.amount end desc limit 1;
  return jsonb_build_object('order_id',made.id,'number',made.number,'currency',money,'shipping_cents',shipping,'items',lines,
    'customer_id',(select customer_id from public.stripe_customers where user_id=p_user),
    'discount',case when d.id is null then null else jsonb_build_object('code_id',d.id,'benefit',d.benefit,'amount',d.amount) end);
end $$;
-- Idempotente: Stripe puede repetir el aviso. Las piezas se descuentan una sola vez, al pasar de pendiente a pagado.
create or replace function public.shop_mark_paid(p_event text,p_type text,p_order uuid,p_payment text,p_total integer,p_email text,p_recipient text,p_phone text,p_address jsonb,p_test boolean,p_discount uuid default null) returns void
language plpgsql security definer set search_path='' as $$
declare o public.shop_orders; short boolean;
begin
  insert into public.stripe_events(id,type) values(p_event,p_type) on conflict do nothing;
  select * into o from public.shop_orders where id=p_order for update;
  if o.id is null or o.status not in('pendiente','cancelado') then return; end if;
  -- Una compra de prueba no mueve las existencias.
  if not p_test then
    perform 1 from public.shop_products where id in(select product_id from public.shop_order_items where order_id=o.id) order by id for update;
    select exists(select 1 from public.shop_order_items i join public.shop_products p on p.id=i.product_id where i.order_id=o.id and p.stock<i.quantity) into short;
    update public.shop_products p set stock=greatest(0,p.stock-i.quantity),updated_at=now() from public.shop_order_items i where i.order_id=o.id and i.product_id=p.id and p.stock is not null;
  end if;
  update public.shop_orders set status='pagado',paid_at=now(),updated_at=now(),payment_id=p_payment,total_cents=coalesce(p_total,total_cents),email=left(coalesce(p_email,''),254),recipient=left(coalesce(p_recipient,''),200),phone=left(coalesce(p_phone,''),40),
    address=p_address,test=p_test,needs_review=coalesce(short,false) where id=o.id;
  if p_discount is not null then update public.offer_codes set used_in_payment=coalesce(used_in_payment,now()) where id=p_discount; end if;
  if o.user_id is not null then perform public.notify_safe('user',o.user_id,'shop_order','Recibimos tu pedido '||o.number,'Te avisaremos aquí cuando '||case o.delivery when 'envio' then 'vaya en camino.' else 'esté listo para recoger.' end,'#cuenta',null,'shop:'||o.id||':pagado'); end if;
  perform public.notify_safe('admins',null,'shop_new','Pedido nuevo: '||o.number||case when p_test then ' (de prueba)' else '' end,case when o.express then 'Pide envío express. ' else '' end||'Encuéntralo en el Panel, en Pedidos.','#admin',null,'shop-admin:'||o.id);
end $$;
-- Reembolso completo: si todavía no salía del restaurante, las piezas vuelven a estar a la venta.
create or replace function public.shop_mark_refunded(p_event text,p_type text,p_payment text) returns void
language plpgsql security definer set search_path='' as $$
declare o public.shop_orders;
begin
  insert into public.stripe_events(id,type) values(p_event,p_type) on conflict do nothing;
  select * into o from public.shop_orders where payment_id=p_payment for update;
  if o.id is null or o.status='reembolsado' then return; end if;
  if not o.test and o.status in('pagado','preparando','listo') then
    update public.shop_products p set stock=p.stock+i.quantity,updated_at=now() from public.shop_order_items i where i.order_id=o.id and i.product_id=p.id and p.stock is not null;
  end if;
  update public.shop_orders set status='reembolsado',updated_at=now() where id=o.id;
end $$;
-- Una aclaración con el banco no cancela el pedido: avisa al equipo para que lo revise antes de entregarlo.
create or replace function public.shop_mark_disputed(p_event text,p_type text,p_payment text) returns void
language plpgsql security definer set search_path='' as $$
declare o public.shop_orders;
begin
  insert into public.stripe_events(id,type) values(p_event,p_type) on conflict do nothing;
  update public.shop_orders set needs_review=true,updated_at=now() where payment_id=p_payment returning * into o;
  if o.id is not null then perform public.notify_safe('admins',null,'shop_dispute','Revisa el pedido '||o.number,'El banco abrió una aclaración por este pago. Míralo en Stripe antes de entregarlo.','#admin',null,'shop-dispute:'||p_event); end if;
end $$;

-- ───────────── Cierre de permisos ─────────────
do $$
declare t text; f record;
  open_to_all text[] := array['shop_catalog'];
  signed_in text[] := array['my_shop_orders','admin_save_shop_product','admin_delete_shop_product','admin_save_shop_settings','admin_shop_orders','admin_set_shop_order'];
  internal text[] := array['shop_available','shop_order_json'];
  server_only text[] := array['shop_open_sessions','shop_cancel_order','shop_attach_session','shop_create_order','shop_mark_paid','shop_mark_refunded','shop_mark_disputed'];
begin
  foreach t in array array['shop_products','shop_settings','shop_orders','shop_order_items'] loop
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
