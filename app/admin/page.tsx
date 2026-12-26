"use client";

import { useEffect, useMemo, useState } from "react";
import type { Tables } from "@/lib/database.types";
import { formatDateTime, startOfTodayIso } from "@/lib/admin";
import { createBrowserSupabaseClient } from "@/lib/supabase";

type Order = Tables<"orders">;
type OrderItem = Tables<"order_items">;

export default function AdminOverviewPage() {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [ordersToday, setOrdersToday] = useState(0);
  const [activeOrders, setActiveOrders] = useState<
    (Order & { tableNumber: string | null })[]
  >([]);
  const [popular, setPopular] = useState<{ name: string; quantity: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const today = startOfTodayIso();
      const [
        { count, error: todayError },
        { data: activeRows, error: activeError },
        { data: itemRows, error: itemError },
      ] = await Promise.all([
        supabase
          .from("orders")
          .select("*", { count: "exact", head: true })
          .gte("created_at", today),
        supabase
          .from("orders")
          .select("*")
          .neq("status", "served")
          .order("created_at", { ascending: true }),
        supabase.from("order_items").select("name, quantity"),
      ]);

      if (todayError || activeError || itemError) {
        if (!cancelled) {
          setError(
            todayError?.message ??
              activeError?.message ??
              itemError?.message ??
              "Could not load overview.",
          );
          setLoading(false);
        }
        return;
      }

      const tableIds = (activeRows ?? [])
        .map((order) => order.table_id)
        .filter((id): id is string => Boolean(id));
      const { data: tableRows } = tableIds.length
        ? await supabase.from("tables").select("id, table_number").in("id", tableIds)
        : { data: [] as { id: string; table_number: string }[] };

      const tableNumbers = new Map(
        (tableRows ?? []).map((table) => [table.id, table.table_number]),
      );

      const counts = new Map<string, number>();
      for (const item of (itemRows ?? []) as Pick<OrderItem, "name" | "quantity">[]) {
        const name = item.name ?? "Item";
        counts.set(name, (counts.get(name) ?? 0) + item.quantity);
      }

      if (!cancelled) {
        setOrdersToday(count ?? 0);
        setActiveOrders(
          (activeRows ?? []).map((order) => ({
            ...order,
            tableNumber: order.table_id
              ? (tableNumbers.get(order.table_id) ?? null)
              : null,
          })),
        );
        setPopular(
          [...counts.entries()]
            .map(([name, quantity]) => ({ name, quantity }))
            .sort((a, b) => b.quantity - a.quantity)
            .slice(0, 5),
        );
        setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  if (loading) {
    return <p className="text-muted">Loading overview…</p>;
  }

  return (
    <div>
      <h2 className="text-3xl font-semibold text-olive">Overview</h2>
      {error ? <p className="mt-4 text-red-700">{error}</p> : null}
      <section className="mt-6 grid gap-4 md:grid-cols-3">
        <article className="rounded-3xl border border-line bg-card p-5">
          <p className="text-sm text-muted">Orders today</p>
          <p className="mt-2 text-4xl font-semibold text-olive">{ordersToday}</p>
        </article>
        <article className="rounded-3xl border border-line bg-card p-5">
          <p className="text-sm text-muted">Active orders</p>
          <p className="mt-2 text-4xl font-semibold text-olive">{activeOrders.length}</p>
        </article>
        <article className="rounded-3xl border border-line bg-card p-5">
          <p className="text-sm text-muted">Popular items</p>
          <ul className="mt-3 space-y-1 text-sm">
            {popular.length === 0 ? (
              <li className="text-muted">No orders yet.</li>
            ) : (
              popular.map((item) => (
                <li key={item.name} className="flex justify-between gap-3">
                  <span>{item.name}</span>
                  <span className="font-semibold">{item.quantity}</span>
                </li>
              ))
            )}
          </ul>
        </article>
      </section>

      <section className="mt-8">
        <h3 className="text-xl font-semibold text-olive">Current active orders</h3>
        {activeOrders.length === 0 ? (
          <p className="mt-3 text-muted">No active orders.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {activeOrders.map((order) => (
              <li
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3"
              >
                <div>
                  <p className="font-semibold text-olive">{order.order_number}</p>
                  <p className="text-sm text-muted">
                    {order.tableNumber ? `Table ${order.tableNumber}` : "No table"} ·{" "}
                    {formatDateTime(order.created_at)}
                  </p>
                </div>
                <span className="rounded-full bg-background px-3 py-1 text-sm font-semibold uppercase text-olive">
                  {order.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
