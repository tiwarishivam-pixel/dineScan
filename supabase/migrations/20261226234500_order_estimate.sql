alter table public.orders
  add column if not exists estimated_minutes integer;

-- Customers may record the preparation estimate, not change status or other fields.
grant update (estimated_minutes) on table public.orders to anon;

create or replace function public.protect_customer_order_updates()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'anon' then
    if new.id is distinct from old.id
      or new.restaurant_id is distinct from old.restaurant_id
      or new.table_id is distinct from old.table_id
      or new.order_number is distinct from old.order_number
      or new.status is distinct from old.status
      or new.notes is distinct from old.notes
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Customers can only record an estimated preparation time';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists orders_protect_customer_updates on public.orders;

create trigger orders_protect_customer_updates
  before update on public.orders
  for each row
  execute function public.protect_customer_order_updates();

create policy "Public can record preparation estimate"
  on public.orders
  for update
  to anon
  using (true)
  with check (true);
