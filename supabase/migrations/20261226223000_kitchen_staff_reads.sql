-- Kitchen staff sign in as authenticated users and need to read related rows.
grant select on table public.order_items to authenticated;
grant select on table public.tables to authenticated;

create policy "Authenticated users can read order items"
  on public.order_items
  for select
  to authenticated
  using (true);

create policy "Authenticated users can read tables"
  on public.tables
  for select
  to authenticated
  using (true);
