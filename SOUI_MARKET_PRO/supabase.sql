-- SOUFI STORE: schema + safe compatibility migration
-- Safe to run on the tables created in the previous setup steps.
-- Never put the Supabase secret/service_role key in the website.

create extension if not exists pgcrypto;

-- Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'customer',
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists role text not null default 'customer';
alter table public.profiles add column if not exists created_at timestamptz not null default now();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,email) values(new.id,new.email)
  on conflict(id) do update set email=excluded.email;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();
insert into public.profiles(id,email) select id,email from auth.users
on conflict(id) do update set email=excluded.email;

-- Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  price numeric(12,2) not null default 0,
  category text not null default 'عام',
  image_url text,
  stock integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.products add column if not exists description text not null default '';
alter table public.products add column if not exists price numeric(12,2) not null default 0;
alter table public.products add column if not exists category text not null default 'عام';
alter table public.products add column if not exists image_url text;
alter table public.products add column if not exists stock integer not null default 0;
alter table public.products add column if not exists is_active boolean not null default true;
alter table public.products add column if not exists created_at timestamptz not null default now();

-- Orders: keep existing UUID ids and old columns; add the columns expected by the app.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  total numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
alter table public.orders add column if not exists total_amount numeric(12,2) not null default 0;
alter table public.orders add column if not exists total numeric(12,2) not null default 0;
alter table public.orders add column if not exists status text not null default 'new';
alter table public.orders add column if not exists created_at timestamptz not null default now();

-- Add a direct FK so PostgREST can resolve orders -> profiles(email).
do $$ begin
  if not exists (select 1 from pg_constraint where conname='orders_user_id_profiles_fkey' and conrelid='public.orders'::regclass) then
    alter table public.orders add constraint orders_user_id_profiles_fkey
      foreign key (user_id) references public.profiles(id) on delete restrict;
  end if;
end $$;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  quantity integer not null default 1,
  price numeric(12,2) not null default 0,
  product_name text not null default '',
  unit_price numeric(12,2) not null default 0
);
alter table public.order_items add column if not exists product_name text not null default '';
alter table public.order_items add column if not exists unit_price numeric(12,2) not null default 0;
alter table public.order_items add column if not exists quantity integer not null default 1;
alter table public.order_items add column if not exists price numeric(12,2) not null default 0;

-- Keep old order item rows readable and allow product deletion without deleting order history.
update public.orders set total_amount=total where total_amount=0 and total<>0;
update public.order_items set unit_price=price where unit_price=0 and price<>0;
update public.order_items set price=unit_price where price=0 and unit_price<>0;
update public.order_items oi set product_name=p.name
from public.products p where oi.product_id=p.id and oi.product_name='';
alter table public.order_items drop constraint if exists order_items_product_id_fkey;
alter table public.order_items add constraint order_items_product_id_fkey
  foreign key(product_id) references public.products(id) on delete set null;

-- RLS
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Public can view active products" on public.products;
drop policy if exists "Anyone reads active products" on public.products;
create policy "Anyone reads active products" on public.products
for select to anon, authenticated using (is_active=true);
drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products
for all to authenticated
using ((auth.jwt()->'app_metadata'->>'role')='admin')
with check ((auth.jwt()->'app_metadata'->>'role')='admin');

drop policy if exists "Users view own profile" on public.profiles;
drop policy if exists "Users read own profile or admins" on public.profiles;
create policy "Users read own profile or admins" on public.profiles
for select to authenticated
using (id=auth.uid() or (auth.jwt()->'app_metadata'->>'role')='admin');

drop policy if exists "Users view own orders" on public.orders;
drop policy if exists "Users read own orders or admins" on public.orders;
create policy "Users read own orders or admins" on public.orders
for select to authenticated
using (user_id=auth.uid() or (auth.jwt()->'app_metadata'->>'role')='admin');

drop policy if exists "Users view own order items" on public.order_items;
drop policy if exists "Users read own order items or admins" on public.order_items;
create policy "Users read own order items or admins" on public.order_items
for select to authenticated
using (
  exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid())
  or (auth.jwt()->'app_metadata'->>'role')='admin'
);

revoke insert, update, delete on public.orders from anon, authenticated;
revoke insert, update, delete on public.order_items from anon, authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select on public.profiles, public.orders, public.order_items to authenticated;
grant update(status) on public.orders to authenticated;
drop policy if exists "Admins update order status" on public.orders;
create policy "Admins update order status" on public.orders
for update to authenticated
using ((auth.jwt()->'app_metadata'->>'role')='admin')
with check ((auth.jwt()->'app_metadata'->>'role')='admin');

-- RPC expected by app.js: supabase.rpc('create_order', {items:[{product_id,quantity}]})
create or replace function public.create_order(items jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
  item jsonb;
  p public.products%rowtype;
  qty integer;
  total_value numeric(12,2) := 0;
begin
  if uid is null then raise exception 'خاصك تسجل الدخول أولا'; end if;
  if items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items)=0 or jsonb_array_length(items)>30 then
    raise exception 'السلة فارغة أو غير صالحة';
  end if;

  -- Reject duplicate product lines so stock checks cannot be bypassed.
  if exists (select 1 from jsonb_array_elements(items) e(value) group by value->>'product_id' having count(*)>1) then
    raise exception 'كل منتج خاصو يكون فالسلة مرة واحدة';
  end if;

  -- Validate all requested products and lock rows while calculating trusted prices.
  for item in select value from jsonb_array_elements(items)
  loop
    if not (item ? 'product_id') or not (item ? 'quantity') then raise exception 'بيانات المنتج غير صالحة'; end if;
    qty := (item->>'quantity')::integer;
    if qty<1 or qty>99 then raise exception 'الكمية غير صالحة'; end if;
    select * into p from public.products
      where id=(item->>'product_id')::uuid and is_active=true
      for update;
    if not found then raise exception 'أحد المنتجات لم يعد متوفرا'; end if;
    if p.stock<qty then raise exception 'الكمية المتوفرة غير كافية للمنتج: %',p.name; end if;
    total_value := total_value + p.price*qty;
  end loop;

  insert into public.orders(user_id,total,total_amount,status)
  values(uid,total_value,total_value,'new') returning id into new_id;

  for item in select value from jsonb_array_elements(items)
  loop
    qty := (item->>'quantity')::integer;
    select * into p from public.products where id=(item->>'product_id')::uuid;
    insert into public.order_items(order_id,product_id,product_name,quantity,price,unit_price)
    values(new_id,p.id,p.name,qty,p.price,p.price);
    update public.products set stock=stock-qty where id=p.id;
  end loop;
  return new_id;
end;
$$;
revoke all on function public.create_order(jsonb) from public;
grant execute on function public.create_order(jsonb) to authenticated;
notify pgrst,'reload schema';

-- After running this file, promote your own admin account separately:
-- update auth.users
-- set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)||'{"role":"admin"}'::jsonb
-- where email='YOUR_EMAIL@gmail.com';
-- Then sign out and sign in again.
