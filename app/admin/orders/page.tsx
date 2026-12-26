"use client";

import { useEffect, useMemo, useState } from "react";
import type { Tables } from "@/lib/database.types";
import { formatDateTime } from "@/lib/admin";
import { formatMoney, toNumber } from "@/lib/money";
import { createBrowserSupabaseClient } from "@/lib/supabase";

type Order = Tables<"orders">;
type OrderItem = Tables<"order_items">;

type HistoryRow = Order & {
  tableNumber: string | null;
  total: number;
};

const STATUSES = ["all", "received", "preparing", "ready", "served"] as const;

export default function AdminOrdersPage() {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("all");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      let query = supabase.from("orders").select("*").order("created_at", { ascending: false });
      if (status !== "all") {
        query = query.eq("status", status);
      }
      if (date) {
        const start = new Date(`${date}T00:00:00`);
        const end = new Date(`${date}T23:59:59.999`);
        query = query.gte("created_at", start.toISOString()).lte("created_at", end.toISOString());
      }

      const { data: orderRows, error: orderError } = await query;
      if (orderError) {
        if (!cancelled) {
          setError(orderError.message);
          setLoading(false);
        }
        return;
      }

      const orders = orderRows ?? [];
      const orderIds = orders.map((order) => order.id);
      const tableIds = orders
        .map((order) => order.table_id)
        .filter((id): id is string => Boolean(id));

      const [{ data: itemRows }, { data: tableRows }] = await Promise.all([
        orderIds.length
          ? supabase.from("order_items").select("*").in("order_id", orderIds)
          : Promise.resolve({ data: [] as OrderItem[] }),
        tableIds.length
          ? supabase.from("tables").select("id, table_number").in("id", tableIds)
          : Promise.resolve({ data: [] as { id: string; table_number: string }[] }),
      ]);

      const totals = new Map<string, number>();
      for (const item of itemRows ?? []) {
        if (!item.order_id) {
          continue;
        }
        totals.set(
          item.order_id,
          (totals.get(item.order_id) ?? 0) + toNumber(item.price) * item.quantity,
        );
      }
      const tableNumbers = new Map(
        (tableRows ?? []).map((table) => [table.id, table.table_number]),
      );

      if (!cancelled) {
        setRows(
          orders.map((order) => ({
            ...order,
            tableNumber: order.table_id
              ? (tableNumbers.get(order.table_id) ?? null)
              : null,
            total: totals.get(order.id) ?? 0,
          })),
        );
        setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [date, status, supabase]);

  return (
    <div>
      <h2 className="text-3xl font-semibold text-olive">Orders</h2>
      {error ? <p className="mt-4 text-red-700">{error}</p> : null}
      <div className="mt-6 flex flex-col gap-3 md:flex-row">
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as (typeof STATUSES)[number])}
          className="rounded-xl border border-line bg-card px-3 py-2"
        >
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {value === "all" ? "All statuses" : value}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="rounded-xl border border-line bg-card px-3 py-2"
        />
      </div>

      {loading ? (
        <p className="mt-6 text-muted">Loading orders…</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-3xl border border-line bg-card">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Table</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((order) => (
                <tr key={order.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-semibold text-olive">{order.order_number}</td>
                  <td className="px-4 py-3">{order.tableNumber ?? "—"}</td>
                  <td className="px-4 py-3 uppercase">{order.status}</td>
                  <td className="px-4 py-3">{formatDateTime(order.created_at)}</td>
                  <td className="px-4 py-3">{formatMoney(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
