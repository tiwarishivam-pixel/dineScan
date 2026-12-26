-- Customers need to read the order they just placed on /track/[orderId].
grant select on table public.orders to anon;
grant select on table public.order_items to anon;

create policy "Public can read orders"
  on public.orders
  for select
  to anon
  using (true);

create policy "Public can read order items"
  on public.order_items
  for select
  to anon
  using (true);

-- Realtime status updates for the tracking page.
alter table public.orders replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
