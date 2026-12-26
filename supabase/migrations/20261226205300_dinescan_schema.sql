-- DineScan schema: restaurants, tables, categories, menu items, orders, and order items.
-- Apply with the Supabase CLI (`supabase db push`) or the SQL editor after linking a project.

create extension if not exists "pgcrypto";

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_url text,
  created_at timestamptz default now()
);

create table public.tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references public.restaurants (id) on delete cascade,
  table_number text not null,
  qr_code_url text,
  created_at timestamptz default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references public.restaurants (id) on delete cascade,
  name text not null,
  sort_order integer default 0
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories (id) on delete cascade,
  name text not null,
  description text,
  price numeric not null,
  image_url text,
  is_available boolean default true
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references public.restaurants (id) on delete cascade,
  table_id uuid references public.tables (id) on delete set null,
  order_number text unique not null,
  status text default 'received',
  notes text,
  created_at timestamptz default now(),
  constraint orders_status_check check (
    status in ('received', 'preparing', 'ready', 'served')
  )
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete set null,
  name text,
  price numeric,
  quantity integer not null,
  notes text
);

create index tables_restaurant_id_idx on public.tables (restaurant_id);
create index categories_restaurant_id_idx on public.categories (restaurant_id);
create index menu_items_category_id_idx on public.menu_items (category_id);
create index orders_restaurant_id_idx on public.orders (restaurant_id);
create index orders_table_id_idx on public.orders (table_id);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_menu_item_id_idx on public.order_items (menu_item_id);

alter table public.restaurants enable row level security;
alter table public.tables enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Table privileges: only the access requested for anon and authenticated.
revoke all on table public.restaurants from anon, authenticated;
revoke all on table public.tables from anon, authenticated;
revoke all on table public.categories from anon, authenticated;
revoke all on table public.menu_items from anon, authenticated;
revoke all on table public.orders from anon, authenticated;
revoke all on table public.order_items from anon, authenticated;

grant select on table public.restaurants to anon;
grant select on table public.tables to anon;
grant select on table public.categories to anon;
grant select on table public.menu_items to anon;
grant insert on table public.orders to anon;
grant insert on table public.order_items to anon;
-- SELECT is required for authenticated UPDATE to locate rows; it is not a write grant.
grant select, update on table public.orders to authenticated;

create policy "Public can read restaurants"
  on public.restaurants
  for select
  to anon
  using (true);

create policy "Public can read tables"
  on public.tables
  for select
  to anon
  using (true);

create policy "Public can read categories"
  on public.categories
  for select
  to anon
  using (true);

create policy "Public can read menu items"
  on public.menu_items
  for select
  to anon
  using (true);

create policy "Public can insert orders"
  on public.orders
  for insert
  to anon
  with check (true);

create policy "Public can insert order items"
  on public.order_items
  for insert
  to anon
  with check (true);

-- Authenticated UPDATE needs a matching SELECT policy so rows are visible.
create policy "Authenticated users can read orders"
  on public.orders
  for select
  to authenticated
  using (true);

create policy "Authenticated users can update orders"
  on public.orders
  for update
  to authenticated
  using (true)
  with check (
    status in ('received', 'preparing', 'ready', 'served')
  );
