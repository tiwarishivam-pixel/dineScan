-- Signed-in staff can manage menu, tables, and restaurant records.
-- Customers (anon) keep read-only menu access and cannot edit these tables.

grant select, insert, update, delete on table public.restaurants to authenticated;
grant select, insert, update, delete on table public.tables to authenticated;
grant select, insert, update, delete on table public.categories to authenticated;
grant select, insert, update, delete on table public.menu_items to authenticated;
grant select on table public.orders to authenticated;
grant select on table public.order_items to authenticated;

create policy "Authenticated users can read restaurants"
  on public.restaurants
  for select
  to authenticated
  using (true);

create policy "Authenticated users can insert restaurants"
  on public.restaurants
  for insert
  to authenticated
  with check (true);

create policy "Authenticated users can update restaurants"
  on public.restaurants
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can read categories"
  on public.categories
  for select
  to authenticated
  using (true);

create policy "Authenticated users can insert categories"
  on public.categories
  for insert
  to authenticated
  with check (true);

create policy "Authenticated users can update categories"
  on public.categories
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can delete categories"
  on public.categories
  for delete
  to authenticated
  using (true);

create policy "Authenticated users can read menu items"
  on public.menu_items
  for select
  to authenticated
  using (true);

create policy "Authenticated users can insert menu items"
  on public.menu_items
  for insert
  to authenticated
  with check (true);

create policy "Authenticated users can update menu items"
  on public.menu_items
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can delete menu items"
  on public.menu_items
  for delete
  to authenticated
  using (true);

create policy "Authenticated users can insert tables"
  on public.tables
  for insert
  to authenticated
  with check (true);

create policy "Authenticated users can update tables"
  on public.tables
  for update
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can delete tables"
  on public.tables
  for delete
  to authenticated
  using (true);
